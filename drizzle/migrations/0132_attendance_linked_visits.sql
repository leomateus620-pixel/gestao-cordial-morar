-- One reference per attendance in the CRM, chosen from the caller's Agenda scope.
CREATE INDEX agenda_events_attendance_visit_start_idx
ON public.agenda_events (atendimento_id, inicio, id)
WHERE tipo = 'visita' AND deleted_at IS NULL AND status IN ('agendado', 'confirmado', 'reagendado');

ALTER TABLE public.agenda_events ADD COLUMN attendance_visit_request_id uuid;
CREATE UNIQUE INDEX agenda_events_attendance_visit_request_uidx
ON public.agenda_events (attendance_visit_request_id) WHERE attendance_visit_request_id IS NOT NULL;
--> statement-breakpoint
CREATE VIEW attendance_crm.future_visits WITH (security_invoker = true) AS
SELECT e.id, e.atendimento_id, e.imobiliaria, e.inicio, e.local
FROM public.agenda_events e
WHERE e.tipo = 'visita' AND e.deleted_at IS NULL
  AND e.status IN ('agendado', 'confirmado', 'reagendado')
  AND e.inicio > statement_timestamp();

GRANT SELECT ON attendance_crm.future_visits TO authenticated, service_role;
-- SELECT FOR SHARE needs an UPDATE privilege on the invoker view as well as on
-- the base row. The existing Agenda UPDATE policy still applies.
GRANT UPDATE (id) ON attendance_crm.future_visits TO authenticated, service_role;
--> statement-breakpoint
CREATE FUNCTION public.attendance_upcoming_visits(p_ids uuid[])
RETURNS TABLE(attendance_id uuid, event_id uuid, imobiliaria public.agenda_imobiliaria, inicio timestamptz, local text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT a.id, v.id, v.imobiliaria, v.inicio, v.local
  FROM public.attendances a
  CROSS JOIN LATERAL (
    SELECT e.id, e.imobiliaria, e.inicio, e.local
    FROM attendance_crm.future_visits e
    WHERE e.atendimento_id = a.id::text
      AND (e.imobiliaria::text = a.imobiliaria OR e.imobiliaria = 'ambas')
    ORDER BY e.inicio, e.id
    LIMIT 1
  ) v
  WHERE a.id = ANY(p_ids) AND auth.uid() IS NOT NULL
    AND NOT public.is_atendimentos_viewer() AND NOT public.is_meta_reviewer()
$$;
REVOKE ALL ON FUNCTION public.attendance_upcoming_visits(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attendance_upcoming_visits(uuid[]) TO authenticated;
--> statement-breakpoint
-- CRM visit creation is serialized by attendance. The caller's RLS still controls
-- all reads and writes in the RPC. This trigger also detects a competing future visit
-- outside the caller's Agenda visibility, without returning its data.
CREATE FUNCTION attendance_crm.finish_new_visit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a public.attendances;
  actor uuid := auth.uid();
BEGIN
  SELECT * INTO a FROM public.attendances
  WHERE id = new.atendimento_id::uuid
    AND imobiliaria = new.imobiliaria::text
    AND (created_by = actor OR corretor_id = actor::text
         OR public.has_role(actor, 'admin') OR public.has_role(actor, 'secretaria'))
    AND public.current_user_has_notification_agency_access(imobiliaria)
  FOR UPDATE;

  IF NOT FOUND OR actor IS DISTINCT FROM new.created_by OR new.tipo <> 'visita'
     OR public.is_atendimentos_viewer() OR public.is_meta_reviewer() THEN
    RAISE EXCEPTION 'Não foi possível salvar a visita neste atendimento.' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM attendance_crm.future_visits v
    WHERE v.atendimento_id = a.id::text AND v.id <> new.id
      AND (v.imobiliaria::text = a.imobiliaria OR v.imobiliaria = 'ambas')
  ) THEN
    RAISE EXCEPTION 'Já existe uma visita vinculada. Confira o compromisso na Agenda com a equipe.';
  END IF;

  -- Outbox da Agenda. O cron existente só enxerga esta linha depois do commit.
  INSERT INTO public.agenda_google_sync_queue(event_id) VALUES (new.id)
  ON CONFLICT (event_id) DO NOTHING;
  RETURN new;
END;
$$;
REVOKE ALL ON FUNCTION attendance_crm.finish_new_visit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER attendance_visit_enqueue
AFTER INSERT ON public.agenda_events FOR EACH ROW
WHEN (new.attendance_visit_request_id IS NOT NULL)
EXECUTE FUNCTION attendance_crm.finish_new_visit();
--> statement-breakpoint
-- Other CRM writers (including edit RPCs and assistant actions) cannot enter Visita
-- without an Agenda reference. Existing rows in Visita can still be edited as usual.
CREATE FUNCTION attendance_crm.require_visit_on_entry()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  visit_start timestamptz;
  new_stage boolean;
  new_status boolean;
BEGIN
  IF tg_op = 'INSERT' THEN
    new_stage := new.pipeline_stage = 'visita';
    new_status := new.status = 'visita_agendada';
  ELSE
    new_stage := new.pipeline_stage = 'visita' AND old.pipeline_stage IS DISTINCT FROM new.pipeline_stage;
    new_status := new.status = 'visita_agendada' AND old.status IS DISTINCT FROM new.status;
  END IF;
  IF NOT coalesce(new_stage OR new_status, false) THEN RETURN new; END IF;

  SELECT v.inicio INTO visit_start FROM attendance_crm.future_visits v
  WHERE v.atendimento_id = new.id::text
    AND (v.imobiliaria::text = new.imobiliaria OR v.imobiliaria = 'ambas')
  ORDER BY (v.inicio = new.proximo_retorno) DESC NULLS LAST, v.inicio, v.id LIMIT 1 FOR SHARE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Agende uma visita vinculada antes de mover o atendimento para Visita.'; END IF;
  IF new.pipeline_stage = 'visita' THEN
    new.status := 'visita_agendada';
    new.proximo_retorno := visit_start;
    new.proximo_passo := 'agendar_visita';
    new.motivo_perda := NULL;
  END IF;
  RETURN new;
END;
$$;
REVOKE ALL ON FUNCTION attendance_crm.require_visit_on_entry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER attendance_require_visit
BEFORE INSERT OR UPDATE OF pipeline_stage, status ON public.attendances
FOR EACH ROW EXECUTE FUNCTION attendance_crm.require_visit_on_entry();
--> statement-breakpoint
CREATE FUNCTION public.attendance_schedule_visit(
  p_id uuid, p_version timestamptz, p_existing_id uuid DEFAULT NULL,
  p_request_id uuid DEFAULT NULL, p_start timestamptz DEFAULT NULL,
  p_duration integer DEFAULT NULL, p_location text DEFAULT NULL, p_notes text DEFAULT NULL
)
RETURNS TABLE(event_id uuid, imobiliaria public.agenda_imobiliaria, inicio timestamptz, local text, updated_at timestamptz, created boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  a public.attendances;
  v attendance_crm.future_visits;
  previous_id uuid;
  inserted boolean := false;
  actor uuid := auth.uid();
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF actor IS NULL OR nullif(auth.jwt()->>'client_id', '') IS NOT NULL
     OR public.is_atendimentos_viewer() OR public.is_meta_reviewer() THEN
    RAISE EXCEPTION 'Você não tem permissão para agendar a visita.' USING ERRCODE = '42501';
  END IF;
  IF (p_existing_id IS NULL) = (p_request_id IS NULL) OR p_version IS NULL THEN
    RAISE EXCEPTION 'Escolha uma visita existente ou informe um novo agendamento.';
  END IF;

  SELECT * INTO a FROM public.attendances WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atendimento indisponível para edição.' USING ERRCODE = '42501';
  END IF;

  SELECT e.* INTO v FROM attendance_crm.future_visits e
  WHERE e.atendimento_id = a.id::text
    AND (e.imobiliaria::text = a.imobiliaria OR e.imobiliaria = 'ambas')
  ORDER BY e.inicio, e.id LIMIT 1 FOR SHARE;

  IF p_request_id IS NOT NULL THEN
    SELECT e.id INTO previous_id FROM public.agenda_events e
    WHERE e.attendance_visit_request_id = p_request_id
      AND e.atendimento_id = a.id::text AND e.created_by = actor;
  END IF;

  -- A retry after commit is a read. It must never recreate a visit that was
  -- subsequently cancelled, moved in the agenda, or superseded in the CRM.
  IF p_existing_id IS NOT NULL AND (v.id IS DISTINCT FROM p_existing_id
     OR v.inicio IS DISTINCT FROM p_start OR v.local IS DISTINCT FROM p_location) THEN
    RAISE EXCEPTION 'A próxima visita mudou. Confira a Agenda antes de confirmar.';
  END IF;
  IF a.pipeline_stage = 'visita' AND a.status = 'visita_agendada'
     AND a.proximo_passo = 'agendar_visita' AND a.proximo_retorno = v.inicio
     AND coalesce(p_existing_id, previous_id) = v.id THEN
    RETURN QUERY SELECT v.id, v.imobiliaria, v.inicio, v.local, a.updated_at, false;
    RETURN;
  END IF;
  IF previous_id IS NOT NULL OR a.updated_at IS DISTINCT FROM p_version THEN
    RAISE EXCEPTION 'O atendimento ou a visita mudou. Confira os dados atualizados antes de confirmar.';
  END IF;
  IF p_existing_id IS NULL THEN
    IF v.id IS NOT NULL THEN
      RAISE EXCEPTION 'Já existe uma visita vinculada. Confira o compromisso antes de avançar.';
    END IF;
    IF p_start IS NULL OR NOT isfinite(p_start) OR p_start <= clock_timestamp() THEN
      RAISE EXCEPTION 'Informe uma data e um horário futuros para a visita.';
    END IF;
    IF p_duration IS NULL OR p_duration < 15 OR p_duration % 15 <> 0 THEN
      RAISE EXCEPTION 'Informe a duração em múltiplos de 15 minutos.';
    END IF;

    -- The existing Agenda trigger supplies the standard internal reminders.
    INSERT INTO public.agenda_events AS e (
      created_by, owner_user_id, tipo, status, prioridade, imobiliaria, titulo,
      descricao, observacoes, inicio, fim, duracao_min, dia_inteiro, repeticao,
      cliente_id, cliente_nome, atendimento_id, imovel_id, imovel_descricao,
      local, responsavel_nome, google_calendar_sync_status, attendance_visit_request_id
    ) VALUES (
      actor, CASE WHEN a.corretor_id ~* uuid_pattern THEN a.corretor_id::uuid ELSE actor END,
      'visita', 'agendado', CASE WHEN a.prioridade = 'urgente' THEN 'urgente' ELSE 'media' END::public.agenda_prioridade,
      a.imobiliaria::public.agenda_imobiliaria, 'Visita — ' || a.cliente_nome,
      nullif(btrim(p_notes), ''), nullif(btrim(p_notes), ''), p_start, p_start + make_interval(mins => p_duration), p_duration,
      false, 'nao', coalesce(a.cliente_convertido_id, a.cliente_id)::text, a.cliente_nome, a.id::text,
      coalesce(a.imovel_id::text, CASE WHEN a.imovel_ref ~* uuid_pattern THEN a.imovel_ref END),
      a.imovel_descricao, nullif(btrim(p_location), ''), a.corretor_nome, 'nao_sincronizado', p_request_id
    ) RETURNING e.id, e.atendimento_id, e.imobiliaria, e.inicio, e.local INTO v;
    inserted := true;
  END IF;

  UPDATE public.attendances SET pipeline_stage = 'visita', status = 'visita_agendada',
    proximo_retorno = v.inicio, proximo_passo = 'agendar_visita', motivo_perda = NULL
  WHERE id = a.id RETURNING * INTO a;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atendimento indisponível para edição.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT v.id, v.imobiliaria, v.inicio, v.local, a.updated_at, inserted;
END;
$$;
REVOKE ALL ON FUNCTION public.attendance_schedule_visit(uuid,timestamptz,uuid,uuid,timestamptz,integer,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attendance_schedule_visit(uuid,timestamptz,uuid,uuid,timestamptz,integer,text,text) TO authenticated;
