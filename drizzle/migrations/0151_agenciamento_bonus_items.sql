-- Bonificações de agenciamento: vínculo explícito com os imóveis, troca de imóvel e auditoria.
ALTER TABLE public.agenciamento_bonuses
  ADD COLUMN IF NOT EXISTS cancelamento_origem text
  CHECK (cancelamento_origem IN ('automatico', 'manual'));

CREATE TABLE public.agenciamento_bonus_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bonus_id uuid NOT NULL REFERENCES public.agenciamento_bonuses(id) ON DELETE CASCADE,
  agenciamento_id uuid REFERENCES public.agenciamentos(id) ON DELETE SET NULL,
  origem text NOT NULL CHECK (origem IN ('automatico', 'troca_manual', 'backfill')),
  vinculado_por_id uuid,
  vinculado_em timestamptz NOT NULL DEFAULT now(),
  ativo boolean NOT NULL DEFAULT true,
  codigo_cordial text,
  codigo_morar text,
  endereco_curto text
);
CREATE UNIQUE INDEX agenciamento_bonus_items_active_agenciamento_idx
  ON public.agenciamento_bonus_items (agenciamento_id) WHERE ativo;
CREATE INDEX agenciamento_bonus_items_bonus_idx ON public.agenciamento_bonus_items (bonus_id, ativo);
CREATE INDEX agenciamento_bonus_items_agenciamento_idx ON public.agenciamento_bonus_items (agenciamento_id);

CREATE TABLE public.agenciamento_bonus_item_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bonus_id uuid NOT NULL REFERENCES public.agenciamento_bonuses(id) ON DELETE CASCADE,
  agenciamento_removido_id uuid REFERENCES public.agenciamentos(id) ON DELETE SET NULL,
  agenciamento_incluido_id uuid REFERENCES public.agenciamentos(id) ON DELETE SET NULL,
  removido_rotulo text,
  incluido_rotulo text,
  origem text NOT NULL CHECK (origem IN ('automatico', 'troca_manual')),
  motivo text NOT NULL,
  feito_por_id uuid,
  feito_por_nome text,
  feito_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agenciamento_bonus_item_changes_bonus_idx
  ON public.agenciamento_bonus_item_changes (bonus_id, feito_em DESC);
CREATE INDEX agenciamento_bonus_item_changes_removido_idx
  ON public.agenciamento_bonus_item_changes (agenciamento_removido_id);
CREATE INDEX agenciamento_bonus_item_changes_incluido_idx
  ON public.agenciamento_bonus_item_changes (agenciamento_incluido_id);

REVOKE ALL ON public.agenciamento_bonus_items, public.agenciamento_bonus_item_changes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agenciamento_bonus_items, public.agenciamento_bonus_item_changes TO authenticated;
GRANT ALL ON public.agenciamento_bonus_items, public.agenciamento_bonus_item_changes TO service_role;
ALTER TABLE public.agenciamento_bonus_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenciamento_bonus_item_changes ENABLE ROW LEVEL SECURITY;

CREATE POLICY bonus_items_select_scope ON public.agenciamento_bonus_items FOR SELECT TO authenticated
  USING (bonus_id IN (SELECT b.id FROM public.agenciamento_bonuses b));
CREATE POLICY meta_reviewer_block ON public.agenciamento_bonus_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.agenciamento_bonus_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
CREATE POLICY bonus_item_changes_select_scope ON public.agenciamento_bonus_item_changes FOR SELECT TO authenticated
  USING (bonus_id IN (SELECT b.id FROM public.agenciamento_bonuses b));
CREATE POLICY meta_reviewer_block ON public.agenciamento_bonus_item_changes AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.agenciamento_bonus_item_changes AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
--> statement-breakpoint
-- Mesma regra de isCountableAgenciamento (src/lib/agenciamentos/track.ts).
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_countable(_a public.agenciamentos)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(_a.status NOT IN ('cancelado', 'reprovado')
    AND _a.fotos_horizontal AND _a.fotos_vertical
    AND _a.cadastrado_morar AND _a.cadastrado_cordial, false)
$$;

CREATE OR REPLACE FUNCTION public.agenciamento_bonus_label(_cordial text, _morar text, _endereco text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(
    NULLIF(concat_ws(' · ', 'C ' || NULLIF(btrim(_cordial), ''), 'M ' || NULLIF(btrim(_morar), '')), ''),
    concat_ws(' · ', 'Sem código', NULLIF(btrim(_endereco), ''))
  )
$$;

CREATE OR REPLACE FUNCTION public.agenciamento_bonus_short_address(_a public.agenciamentos)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT left(COALESCE(NULLIF(btrim(_a.endereco), ''), NULLIF(btrim(_a.bairro), '')), 80)
$$;

-- Motivos pelos quais um item não conta para a bonificação; vazio = conta.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_item_issues(
  _a public.agenciamentos, _b public.agenciamento_bonuses, _origem text
) RETURNS text[] LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN _a.id IS NULL THEN ARRAY['Agenciamento excluído'] ELSE array_remove(ARRAY[
    CASE WHEN _a.status = 'reprovado' THEN 'Agenciamento reprovado' END,
    CASE WHEN _a.status = 'cancelado' THEN 'Agenciamento cancelado' END,
    CASE WHEN NOT _a.fotos_horizontal THEN 'Sem fotos horizontais' END,
    CASE WHEN NOT _a.fotos_vertical THEN 'Sem fotos verticais' END,
    CASE WHEN NOT _a.cadastrado_morar THEN 'Sem cadastro Morar' END,
    CASE WHEN NOT _a.cadastrado_cordial THEN 'Sem cadastro Cordial' END,
    CASE WHEN public._try_uuid(_a.corretor_id) IS DISTINCT FROM _b.corretor_id THEN 'Pertence a outro corretor' END,
    CASE WHEN _a.finalidade IS DISTINCT FROM _b.categoria THEN 'Finalidade diferente da bonificação' END,
    CASE WHEN _b.categoria = 'venda' AND _origem <> 'troca_manual'
      AND date_trunc('month', _a.data_agenciamento)::date IS DISTINCT FROM _b.periodo_ref
      THEN 'Fora do mês da bonificação' END
  ], NULL) END
$$;

-- Itens válidos e placas válidas de uma bonificação.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_valid_counts(_bonus_id uuid, OUT validos integer, OUT placas integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*) FILTER (WHERE cardinality(s.issues) = 0)::int,
         count(*) FILTER (WHERE cardinality(s.issues) = 0 AND s.placa)::int
  FROM (
    SELECT public.agenciamento_bonus_item_issues(a, b, i.origem) AS issues,
           COALESCE(a.placa_instalada, false) AS placa
    FROM public.agenciamento_bonus_items i
    JOIN public.agenciamento_bonuses b ON b.id = i.bonus_id
    LEFT JOIN public.agenciamentos a ON a.id = i.agenciamento_id
    WHERE i.bonus_id = _bonus_id AND i.ativo
  ) s
$$;

-- Agenciamentos válidos e livres do ciclo de uma bonificação.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_free_counts(
  _corretor_id uuid, _categoria text, _periodo date, OUT livres integer, OUT placas integer
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int, count(*) FILTER (WHERE a.placa_instalada)::int
  FROM public.agenciamentos a
  WHERE public._try_uuid(a.corretor_id) = _corretor_id
    AND a.finalidade = _categoria
    AND public.agenciamento_bonus_countable(a)
    AND (_categoria = 'aluguel' OR date_trunc('month', a.data_agenciamento)::date = _periodo)
    AND NOT EXISTS (SELECT 1 FROM public.agenciamento_bonus_items x WHERE x.agenciamento_id = a.id AND x.ativo)
$$;
--> statement-breakpoint
-- Completa uma bonificação com agenciamentos válidos livres do ciclo; troca itens que deixaram de valer.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_fill(_bonus_id uuid, _origem text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.agenciamento_bonuses%ROWTYPE;
  v_target integer;
  v_valid integer;
  v_plaques integer;
  v_need_plaque boolean;
  v_cand public.agenciamentos%ROWTYPE;
  v_old_id uuid;
  v_old_ag uuid;
  v_old_label text;
  v_old_issues text[];
  v_rows integer;
  v_guard integer := 0;
BEGIN
  SELECT * INTO b FROM public.agenciamento_bonuses WHERE id = _bonus_id;
  IF NOT FOUND THEN RETURN; END IF;
  v_target := CASE WHEN b.categoria = 'venda' THEN 8 ELSE 10 END;

  LOOP
    v_guard := v_guard + 1;
    EXIT WHEN v_guard > 40;
    SELECT c.validos, c.placas INTO v_valid, v_plaques FROM public.agenciamento_bonus_valid_counts(b.id) c;
    EXIT WHEN v_valid >= v_target;
    v_need_plaque := b.categoria = 'venda' AND (4 - v_plaques) >= (v_target - v_valid);

    SELECT a.* INTO v_cand
    FROM public.agenciamentos a
    WHERE public._try_uuid(a.corretor_id) = b.corretor_id
      AND a.finalidade = b.categoria
      AND public.agenciamento_bonus_countable(a)
      AND (b.categoria = 'aluguel' OR date_trunc('month', a.data_agenciamento)::date = b.periodo_ref)
      AND (NOT v_need_plaque OR a.placa_instalada)
      AND NOT EXISTS (SELECT 1 FROM public.agenciamento_bonus_items x WHERE x.agenciamento_id = a.id AND x.ativo)
    ORDER BY (b.categoria = 'venda' AND a.placa_instalada), a.data_agenciamento, a.created_at, a.id
    LIMIT 1;
    EXIT WHEN NOT FOUND;

    v_old_id := NULL;
    SELECT i.id, i.agenciamento_id,
           public.agenciamento_bonus_label(COALESCE(a.codigo_cordial, i.codigo_cordial), COALESCE(a.codigo_morar, i.codigo_morar), i.endereco_curto),
           public.agenciamento_bonus_item_issues(a, b, i.origem)
      INTO v_old_id, v_old_ag, v_old_label, v_old_issues
    FROM public.agenciamento_bonus_items i
    LEFT JOIN public.agenciamentos a ON a.id = i.agenciamento_id
    WHERE i.bonus_id = b.id AND i.ativo
      AND cardinality(public.agenciamento_bonus_item_issues(a, b, i.origem)) > 0
    ORDER BY i.vinculado_em, i.id
    LIMIT 1;

    INSERT INTO public.agenciamento_bonus_items
      (bonus_id, agenciamento_id, origem, codigo_cordial, codigo_morar, endereco_curto)
    VALUES (b.id, v_cand.id, _origem, v_cand.codigo_cordial, v_cand.codigo_morar,
            public.agenciamento_bonus_short_address(v_cand))
    ON CONFLICT (agenciamento_id) WHERE ativo DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    EXIT WHEN v_rows = 0;

    IF v_old_id IS NOT NULL THEN
      UPDATE public.agenciamento_bonus_items SET ativo = false WHERE id = v_old_id;
      INSERT INTO public.agenciamento_bonus_item_changes
        (bonus_id, agenciamento_removido_id, agenciamento_incluido_id, removido_rotulo, incluido_rotulo,
         origem, motivo, feito_por_nome)
      VALUES (b.id, v_old_ag, v_cand.id, v_old_label,
              public.agenciamento_bonus_label(v_cand.codigo_cordial, v_cand.codigo_morar, public.agenciamento_bonus_short_address(v_cand)),
              'automatico',
              'Troca automática: ' || COALESCE(array_to_string(v_old_issues, ', '), 'imóvel deixou de contar'),
              'Sistema');
    END IF;
  END LOOP;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_recalc(_corretor_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_nome text;
  v_prev text;
  v_item record;
  c record;
  b public.agenciamento_bonuses%ROWTYPE;
  v_new public.agenciamento_bonuses%ROWTYPE;
  v_target integer;
  v_valid integer;
  v_plaques integer;
  v_free integer;
  v_free_plaques integer;
  v_total integer;
  v_total_plaques integer;
  v_allowed integer;
  v_next integer;
BEGIN
  IF _corretor_id IS NULL THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agenciamento_bonus:' || _corretor_id::text, 0));
  v_prev := current_setting('app.agenciamento_bonus_recalc', true);
  PERFORM set_config('app.agenciamento_bonus_recalc', '1', true);
  SELECT nome INTO v_nome FROM public.profiles WHERE id = _corretor_id;

  -- Itens de bonificação pendente cujo agenciamento foi excluído, transferido ou reclassificado saem do vínculo.
  FOR v_item IN
    SELECT i.id, i.bonus_id, i.agenciamento_id,
           public.agenciamento_bonus_label(COALESCE(a.codigo_cordial, i.codigo_cordial), COALESCE(a.codigo_morar, i.codigo_morar), i.endereco_curto) AS rotulo
    FROM public.agenciamento_bonus_items i
    JOIN public.agenciamento_bonuses pb ON pb.id = i.bonus_id
    LEFT JOIN public.agenciamentos a ON a.id = i.agenciamento_id
    WHERE pb.corretor_id = _corretor_id AND pb.status = 'pendente' AND i.ativo
      AND (a.id IS NULL
        OR public._try_uuid(a.corretor_id) IS DISTINCT FROM pb.corretor_id
        OR a.finalidade IS DISTINCT FROM pb.categoria)
  LOOP
    UPDATE public.agenciamento_bonus_items SET ativo = false WHERE id = v_item.id;
    INSERT INTO public.agenciamento_bonus_item_changes
      (bonus_id, agenciamento_removido_id, removido_rotulo, origem, motivo, feito_por_nome)
    VALUES (v_item.bonus_id, v_item.agenciamento_id, v_item.rotulo, 'automatico',
            'Agenciamento excluído, transferido ou reclassificado', 'Sistema');
  END LOOP;

  FOR c IN
    SELECT 'venda'::text AS categoria, s.periodo
    FROM (
      SELECT date_trunc('month', a.data_agenciamento)::date AS periodo
      FROM public.agenciamentos a
      WHERE public._try_uuid(a.corretor_id) = _corretor_id
        AND a.finalidade = 'venda' AND public.agenciamento_bonus_countable(a)
      UNION
      SELECT eb.periodo_ref FROM public.agenciamento_bonuses eb
      WHERE eb.corretor_id = _corretor_id AND eb.categoria = 'venda'
        AND (eb.status = 'pendente' OR (eb.status = 'cancelada' AND eb.cancelamento_origem = 'automatico'))
    ) s
    WHERE s.periodo IS NOT NULL
    UNION ALL
    SELECT 'aluguel'::text, NULL::date
    ORDER BY 1, 2
  LOOP
    v_target := CASE WHEN c.categoria = 'venda' THEN 8 ELSE 10 END;

    -- (c) pendentes: troca automática do que deixou de valer; sem nenhum item válido, cancela.
    FOR b IN
      SELECT * FROM public.agenciamento_bonuses eb
      WHERE eb.corretor_id = _corretor_id AND eb.categoria = c.categoria
        AND eb.periodo_ref IS NOT DISTINCT FROM c.periodo AND eb.status = 'pendente'
      ORDER BY eb.nivel
    LOOP
      PERFORM public.agenciamento_bonus_fill(b.id, 'automatico');
      SELECT vc.validos, vc.placas INTO v_valid, v_plaques FROM public.agenciamento_bonus_valid_counts(b.id) vc;
      IF v_valid = 0 THEN
        UPDATE public.agenciamento_bonus_items SET ativo = false WHERE bonus_id = b.id AND ativo;
        UPDATE public.agenciamento_bonuses
          SET status = 'cancelada', cancelamento_origem = 'automatico' WHERE id = b.id;
      ELSIF (b.listings_count, b.placas_count) IS DISTINCT FROM (v_valid, v_plaques) THEN
        UPDATE public.agenciamento_bonuses
          SET listings_count = v_valid, placas_count = v_plaques WHERE id = b.id;
      END IF;
    END LOOP;

    -- (d) reabre cancelamento automático quando o ciclo volta a ter itens livres suficientes.
    FOR b IN
      SELECT * FROM public.agenciamento_bonuses eb
      WHERE eb.corretor_id = _corretor_id AND eb.categoria = c.categoria
        AND eb.periodo_ref IS NOT DISTINCT FROM c.periodo
        AND eb.status = 'cancelada' AND eb.cancelamento_origem = 'automatico'
      ORDER BY eb.nivel
    LOOP
      SELECT fc.livres, fc.placas INTO v_free, v_free_plaques
      FROM public.agenciamento_bonus_free_counts(_corretor_id, c.categoria, c.periodo) fc;
      EXIT WHEN v_free < v_target OR (c.categoria = 'venda' AND v_free_plaques < 4);
      UPDATE public.agenciamento_bonuses
        SET status = 'pendente', cancelamento_origem = NULL WHERE id = b.id;
      PERFORM public.agenciamento_bonus_fill(b.id, 'automatico');
      SELECT vc.validos, vc.placas INTO v_valid, v_plaques FROM public.agenciamento_bonus_valid_counts(b.id) vc;
      UPDATE public.agenciamento_bonuses
        SET listings_count = v_valid, placas_count = v_plaques WHERE id = b.id;
    END LOOP;

    -- (b) cria o próximo nível quando o ciclo cumpre a meta e há itens livres para compô-lo.
    LOOP
      SELECT fc.livres, fc.placas INTO v_free, v_free_plaques
      FROM public.agenciamento_bonus_free_counts(_corretor_id, c.categoria, c.periodo) fc;
      EXIT WHEN v_free < v_target OR (c.categoria = 'venda' AND v_free_plaques < 4);

      SELECT count(*)::int, count(*) FILTER (WHERE a.placa_instalada)::int
        INTO v_total, v_total_plaques
      FROM public.agenciamentos a
      WHERE public._try_uuid(a.corretor_id) = _corretor_id
        AND a.finalidade = c.categoria AND public.agenciamento_bonus_countable(a)
        AND (c.categoria = 'aluguel' OR date_trunc('month', a.data_agenciamento)::date = c.periodo);
      v_allowed := CASE WHEN c.categoria = 'venda'
        THEN LEAST(v_total / 8, v_total_plaques / 4) ELSE v_total / 10 END;

      SELECT COALESCE(max(eb.nivel), 0) + 1 INTO v_next
      FROM public.agenciamento_bonuses eb
      WHERE eb.corretor_id = _corretor_id AND eb.categoria = c.categoria
        AND eb.periodo_ref IS NOT DISTINCT FROM c.periodo;
      EXIT WHEN v_next > v_allowed;

      v_new := NULL;
      INSERT INTO public.agenciamento_bonuses
        (corretor_id, corretor_nome, categoria, periodo_ref, nivel, listings_count, placas_count)
      VALUES (_corretor_id, v_nome, c.categoria, c.periodo, v_next, 0, 0)
      ON CONFLICT DO NOTHING
      RETURNING * INTO v_new;
      EXIT WHEN v_new.id IS NULL;

      PERFORM public.agenciamento_bonus_fill(v_new.id, 'automatico');
      SELECT vc.validos, vc.placas INTO v_valid, v_plaques FROM public.agenciamento_bonus_valid_counts(v_new.id) vc;
      UPDATE public.agenciamento_bonuses
        SET listings_count = v_valid, placas_count = v_plaques WHERE id = v_new.id
        RETURNING * INTO v_new;
      PERFORM public.agenciamento_bonus_notify(v_new);
    END LOOP;
  END LOOP;

  PERFORM set_config('app.agenciamento_bonus_recalc', COALESCE(v_prev, ''), true);
END;
$$;

-- Recalcula primeiro o corretor antigo para liberar o imóvel antes de contar para o novo.
CREATE OR REPLACE FUNCTION public.agenciamentos_bonus_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_new uuid;
  v_old uuid;
BEGIN
  IF TG_OP <> 'DELETE' THEN v_new := public._try_uuid(NEW.corretor_id); END IF;
  IF TG_OP <> 'INSERT' THEN v_old := public._try_uuid(OLD.corretor_id); END IF;

  IF v_old IS NOT NULL AND v_old IS DISTINCT FROM v_new THEN
    PERFORM public.agenciamento_bonus_recalc(v_old);
  END IF;
  IF v_new IS NOT NULL THEN PERFORM public.agenciamento_bonus_recalc(v_new); END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Mudança de status feita por pessoa (fora da recalc): origem do cancelamento e bloqueio de bonificação incompleta.
CREATE OR REPLACE FUNCTION public.agenciamento_bonuses_status_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_target integer;
  v_valid integer;
  v_plaques integer;
BEGIN
  IF COALESCE(current_setting('app.agenciamento_bonus_recalc', true), '') = '1' THEN RETURN NEW; END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;

  IF OLD.status = 'pendente' AND NEW.status IN ('aprovada', 'paga') THEN
    v_target := CASE WHEN NEW.categoria = 'venda' THEN 8 ELSE 10 END;
    SELECT vc.validos, vc.placas INTO v_valid, v_plaques FROM public.agenciamento_bonus_valid_counts(NEW.id) vc;
    IF v_valid < v_target OR (NEW.categoria = 'venda' AND v_plaques < 4) THEN
      RAISE EXCEPTION 'Bonificação incompleta: % de % imóveis válidos%. Troque os imóveis com pendência antes de aprovar ou pagar.',
        v_valid, v_target,
        CASE WHEN NEW.categoria = 'venda' THEN ' e ' || v_plaques || ' de 4 placas' ELSE '' END
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF NEW.status = 'cancelada' THEN
    NEW.cancelamento_origem := 'manual';
  ELSIF OLD.status = 'cancelada' THEN
    NEW.cancelamento_origem := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.agenciamento_bonuses_status_after()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(current_setting('app.agenciamento_bonus_recalc', true), '') = '1' THEN RETURN NULL; END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NULL; END IF;
  IF NEW.status = 'cancelada' THEN
    UPDATE public.agenciamento_bonus_items SET ativo = false WHERE bonus_id = NEW.id AND ativo;
  END IF;
  IF NEW.status = 'cancelada' OR OLD.status = 'cancelada' THEN
    PERFORM public.agenciamento_bonus_recalc(NEW.corretor_id);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS agenciamento_bonuses_status_guard_trg ON public.agenciamento_bonuses;
CREATE TRIGGER agenciamento_bonuses_status_guard_trg
  BEFORE UPDATE OF status ON public.agenciamento_bonuses
  FOR EACH ROW EXECUTE FUNCTION public.agenciamento_bonuses_status_guard();
DROP TRIGGER IF EXISTS agenciamento_bonuses_status_after_trg ON public.agenciamento_bonuses;
CREATE TRIGGER agenciamento_bonuses_status_after_trg
  AFTER UPDATE OF status ON public.agenciamento_bonuses
  FOR EACH ROW EXECUTE FUNCTION public.agenciamento_bonuses_status_after();
--> statement-breakpoint
-- Leitura: itens, totais e histórico de trocas por bonificação visível a quem chama.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_details(_bonus_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'bonus_id', b.id,
    'meta', t.meta,
    'validos', COALESCE(s.validos, 0),
    'placas_validas', COALESCE(s.placas, 0),
    'incompleta', b.status <> 'cancelada'
      AND (COALESCE(s.validos, 0) < t.meta OR (b.categoria = 'venda' AND COALESCE(s.placas, 0) < 4)),
    'itens', COALESCE(s.itens, '[]'::jsonb),
    'trocas', COALESCE(ch.trocas, '[]'::jsonb)
  )), '[]'::jsonb)
  FROM public.agenciamento_bonuses b
  CROSS JOIN LATERAL (SELECT CASE WHEN b.categoria = 'venda' THEN 8 ELSE 10 END AS meta) t
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE cardinality(q.issues) = 0)::int AS validos,
           count(*) FILTER (WHERE cardinality(q.issues) = 0 AND q.placa)::int AS placas,
           jsonb_agg(jsonb_build_object(
             'item_id', q.id,
             'agenciamento_id', q.agenciamento_id,
             'codigo_cordial', q.codigo_cordial,
             'codigo_morar', q.codigo_morar,
             'imobiliaria', q.imobiliaria,
             'endereco_curto', q.endereco_curto,
             'data_agenciamento', q.data_agenciamento,
             'placa_instalada', q.placa,
             'conta', cardinality(q.issues) = 0,
             'motivos', to_jsonb(q.issues),
             'validado', q.validado,
             'origem', q.origem
           ) ORDER BY q.data_agenciamento NULLS LAST, q.vinculado_em, q.id) AS itens
    FROM (
      SELECT i.id, i.agenciamento_id, i.origem, i.vinculado_em,
             COALESCE(a.codigo_cordial, i.codigo_cordial) AS codigo_cordial,
             COALESCE(a.codigo_morar, i.codigo_morar) AS codigo_morar,
             a.imobiliaria,
             COALESCE(public.agenciamento_bonus_short_address(a), i.endereco_curto) AS endereco_curto,
             a.data_agenciamento,
             COALESCE(a.placa_instalada, false) AS placa,
             COALESCE(a.validado, false) AS validado,
             public.agenciamento_bonus_item_issues(a, b, i.origem) AS issues
      FROM public.agenciamento_bonus_items i
      LEFT JOIN public.agenciamentos a ON a.id = i.agenciamento_id
      WHERE i.bonus_id = b.id AND i.ativo
    ) q
  ) s ON true
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id,
      'removido', c.removido_rotulo,
      'incluido', c.incluido_rotulo,
      'origem', c.origem,
      'motivo', c.motivo,
      'feito_por', c.feito_por_nome,
      'feito_em', c.feito_em
    ) ORDER BY c.feito_em DESC, c.id) AS trocas
    FROM public.agenciamento_bonus_item_changes c
    WHERE c.bonus_id = b.id
  ) ch ON true
  WHERE (_bonus_id IS NULL OR b.id = _bonus_id)
    AND auth.uid() IS NOT NULL
    AND NOT public.is_meta_reviewer()
    AND NOT public.is_atendimentos_viewer()
    AND (b.corretor_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'secretaria'::public.app_role))
$$;

-- Agenciamentos que podem entrar em uma bonificação pendente (mesma regra da troca).
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_swap_candidates(_bonus_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.agenciamento_bonuses%ROWTYPE;
  v_admin boolean;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.is_meta_reviewer() OR public.is_atendimentos_viewer() THEN
    RAISE EXCEPTION 'Você não tem permissão para trocar imóveis de bonificações.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO b FROM public.agenciamento_bonuses WHERE id = _bonus_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bonificação não encontrada.' USING ERRCODE = 'P0002'; END IF;
  v_admin := public.has_role(auth.uid(), 'admin'::public.app_role);
  IF NOT v_admin AND b.corretor_id <> auth.uid() THEN
    RAISE EXCEPTION 'Somente o administrador ou o corretor dono da bonificação pode trocar imóveis.' USING ERRCODE = '42501';
  END IF;
  IF b.status <> 'pendente' THEN RETURN '[]'::jsonb; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'agenciamento_id', a.id,
    'codigo_cordial', a.codigo_cordial,
    'codigo_morar', a.codigo_morar,
    'imobiliaria', a.imobiliaria,
    'endereco_curto', public.agenciamento_bonus_short_address(a),
    'bairro', a.bairro,
    'data_agenciamento', a.data_agenciamento,
    'placa_instalada', a.placa_instalada,
    'validado', a.validado,
    'mesmo_ciclo', b.categoria = 'aluguel' OR date_trunc('month', a.data_agenciamento)::date = b.periodo_ref
  ) ORDER BY a.data_agenciamento, a.created_at, a.id), '[]'::jsonb)
  INTO v_result
  FROM public.agenciamentos a
  WHERE public._try_uuid(a.corretor_id) = b.corretor_id
    AND a.finalidade = b.categoria
    AND public.agenciamento_bonus_countable(a)
    AND (b.categoria = 'aluguel' OR v_admin OR date_trunc('month', a.data_agenciamento)::date = b.periodo_ref)
    AND NOT EXISTS (SELECT 1 FROM public.agenciamento_bonus_items x WHERE x.agenciamento_id = a.id AND x.ativo);
  RETURN v_result;
END;
$$;
--> statement-breakpoint
-- Troca manual de um imóvel de bonificação pendente.
CREATE OR REPLACE FUNCTION public.agenciamento_bonus_swap_item(
  _bonus_id uuid, _agenciamento_removido_id uuid, _agenciamento_incluido_id uuid, _motivo text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_motivo text := btrim(COALESCE(_motivo, ''));
  b public.agenciamento_bonuses%ROWTYPE;
  v_item public.agenciamento_bonus_items%ROWTYPE;
  v_old public.agenciamentos%ROWTYPE;
  v_inc public.agenciamentos%ROWTYPE;
  v_old_valid boolean;
  v_before integer;
  v_after integer;
  v_nome text;
BEGIN
  IF v_uid IS NULL OR public.is_meta_reviewer() OR public.is_atendimentos_viewer() THEN
    RAISE EXCEPTION 'Você não tem permissão para trocar imóveis de bonificações.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO b FROM public.agenciamento_bonuses WHERE id = _bonus_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bonificação não encontrada.' USING ERRCODE = 'P0002'; END IF;
  v_admin := public.has_role(v_uid, 'admin'::public.app_role);
  IF NOT v_admin AND b.corretor_id <> v_uid THEN
    RAISE EXCEPTION 'Somente o administrador ou o corretor dono da bonificação pode trocar imóveis.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agenciamento_bonus:' || b.corretor_id::text, 0));
  SELECT * INTO b FROM public.agenciamento_bonuses WHERE id = _bonus_id;
  IF b.status <> 'pendente' THEN
    RAISE EXCEPTION 'Só é possível trocar imóveis de bonificação pendente.' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(v_motivo) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo da troca (mínimo 3 caracteres).' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(v_motivo) > 500 THEN
    RAISE EXCEPTION 'O motivo deve ter no máximo 500 caracteres.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_item FROM public.agenciamento_bonus_items
  WHERE bonus_id = b.id AND agenciamento_id = _agenciamento_removido_id AND ativo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'O imóvel a remover não faz parte desta bonificação.' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_old FROM public.agenciamentos WHERE id = _agenciamento_removido_id;

  SELECT * INTO v_inc FROM public.agenciamentos WHERE id = _agenciamento_incluido_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'O agenciamento escolhido não foi encontrado.' USING ERRCODE = 'P0001';
  END IF;
  IF public._try_uuid(v_inc.corretor_id) IS DISTINCT FROM b.corretor_id THEN
    RAISE EXCEPTION 'O agenciamento escolhido pertence a outro corretor.' USING ERRCODE = 'P0001';
  END IF;
  IF v_inc.finalidade IS DISTINCT FROM b.categoria THEN
    RAISE EXCEPTION 'O agenciamento escolhido não é da mesma finalidade da bonificação.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.agenciamento_bonus_countable(v_inc) THEN
    RAISE EXCEPTION 'O agenciamento escolhido ainda não conta para bonificação (checklist incompleto, reprovado ou cancelado).' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.agenciamento_bonus_items x WHERE x.agenciamento_id = v_inc.id AND x.ativo) THEN
    RAISE EXCEPTION 'O agenciamento escolhido já faz parte de outra bonificação ativa.' USING ERRCODE = 'P0001';
  END IF;
  IF b.categoria = 'venda' AND NOT v_admin
     AND date_trunc('month', v_inc.data_agenciamento)::date IS DISTINCT FROM b.periodo_ref THEN
    RAISE EXCEPTION 'O agenciamento escolhido é de outro mês. Somente o administrador pode incluir imóvel de outro mês.' USING ERRCODE = 'P0001';
  END IF;

  IF b.categoria = 'venda' THEN
    v_old_valid := cardinality(public.agenciamento_bonus_item_issues(v_old, b, v_item.origem)) = 0;
    SELECT vc.placas INTO v_before FROM public.agenciamento_bonus_valid_counts(b.id) vc;
    v_after := v_before
      - CASE WHEN v_old_valid AND COALESCE(v_old.placa_instalada, false) THEN 1 ELSE 0 END
      + CASE WHEN v_inc.placa_instalada THEN 1 ELSE 0 END;
    IF v_after < 4 AND v_after < v_before THEN
      RAISE EXCEPTION 'A troca deixaria a bonificação com menos de 4 imóveis com placa. Escolha um imóvel com placa.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT nome INTO v_nome FROM public.profiles WHERE id = v_uid;
  UPDATE public.agenciamento_bonus_items SET ativo = false WHERE id = v_item.id;
  INSERT INTO public.agenciamento_bonus_items
    (bonus_id, agenciamento_id, origem, vinculado_por_id, codigo_cordial, codigo_morar, endereco_curto)
  VALUES (b.id, v_inc.id, 'troca_manual', v_uid, v_inc.codigo_cordial, v_inc.codigo_morar,
          public.agenciamento_bonus_short_address(v_inc));
  INSERT INTO public.agenciamento_bonus_item_changes
    (bonus_id, agenciamento_removido_id, agenciamento_incluido_id, removido_rotulo, incluido_rotulo,
     origem, motivo, feito_por_id, feito_por_nome)
  VALUES (b.id, v_old.id, v_inc.id,
          public.agenciamento_bonus_label(COALESCE(v_old.codigo_cordial, v_item.codigo_cordial), COALESCE(v_old.codigo_morar, v_item.codigo_morar), COALESCE(public.agenciamento_bonus_short_address(v_old), v_item.endereco_curto)),
          public.agenciamento_bonus_label(v_inc.codigo_cordial, v_inc.codigo_morar, public.agenciamento_bonus_short_address(v_inc)),
          'troca_manual', v_motivo, v_uid, v_nome);

  PERFORM public.agenciamento_bonus_recalc(b.corretor_id);
  RETURN public.agenciamento_bonus_details(b.id) -> 0;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.agenciamento_bonus_countable(public.agenciamentos) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_label(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_short_address(public.agenciamentos) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_item_issues(public.agenciamentos, public.agenciamento_bonuses, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_valid_counts(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_free_counts(uuid, text, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_fill(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_recalc(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamentos_bonus_sync() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonuses_status_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonuses_status_after() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_details(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_swap_candidates(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.agenciamento_bonus_swap_item(uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agenciamento_bonus_countable(public.agenciamentos),
  public.agenciamento_bonus_label(text, text, text),
  public.agenciamento_bonus_short_address(public.agenciamentos),
  public.agenciamento_bonus_item_issues(public.agenciamentos, public.agenciamento_bonuses, text),
  public.agenciamento_bonus_valid_counts(uuid),
  public.agenciamento_bonus_free_counts(uuid, text, date),
  public.agenciamento_bonus_fill(uuid, text),
  public.agenciamento_bonus_recalc(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.agenciamento_bonus_details(uuid),
  public.agenciamento_bonus_swap_candidates(uuid),
  public.agenciamento_bonus_swap_item(uuid, uuid, uuid, text) TO authenticated, service_role;
--> statement-breakpoint
-- Backfill determinístico: vincula os imóveis das bonificações existentes, na ordem do nível.
DO $$
DECLARE
  b record;
  v_corretor uuid;
BEGIN
  PERFORM set_config('app.agenciamento_bonus_recalc', '1', true);
  FOR b IN
    SELECT id FROM public.agenciamento_bonuses
    WHERE status IN ('pendente', 'aprovada', 'paga')
    ORDER BY corretor_id, categoria, periodo_ref NULLS FIRST, nivel
  LOOP
    PERFORM public.agenciamento_bonus_fill(b.id, 'backfill');
  END LOOP;
  PERFORM set_config('app.agenciamento_bonus_recalc', '', true);

  -- Canceladas existentes vieram da recalc antiga: contam como cancelamento automático e podem reabrir.
  UPDATE public.agenciamento_bonuses SET cancelamento_origem = 'automatico'
  WHERE status = 'cancelada' AND cancelamento_origem IS NULL;

  FOR v_corretor IN
    SELECT DISTINCT corretor_id FROM public.agenciamento_bonuses
    WHERE status = 'pendente' OR (status = 'cancelada' AND cancelamento_origem = 'automatico')
  LOOP
    PERFORM public.agenciamento_bonus_recalc(v_corretor);
  END LOOP;
END $$;