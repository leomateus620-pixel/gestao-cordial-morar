-- Existing callers omit p_mode. Only the corrected reader requests legacy recovery.
DROP FUNCTION public.inspection_note_transcription_claim(uuid, integer);
--> statement-breakpoint
CREATE FUNCTION public.inspection_note_transcription_claim(
  p_note uuid, p_segments integer DEFAULT 1, p_mode text DEFAULT 'auto')
RETURNS TABLE(claimed boolean, lease_token uuid, note jsonb)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.inspection_notes; t uuid := gen_random_uuid(); recovery boolean;
BEGIN
  SELECT * INTO r FROM public.inspection_notes WHERE id = p_note FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Relato não encontrado.' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.inspection_can_edit(r.inspection_id) THEN
    RAISE EXCEPTION 'Vistoria concluída ou sem acesso para edição.' USING ERRCODE = '42501'; END IF;

  recovery := r.status = 'pendente_transcricao' AND r.transcription_state = 'falhou'
    AND nullif(trim(r.approved_text), '') IS NULL
    AND r.transcription_error = 'não foi possível entender o áudio. Grave novamente ou digite.';
  IF r.source <> 'voz' OR r.audio_path IS NULL OR r.transcript_original IS NOT NULL
     OR r.status IN ('descartado','revisado') OR r.transcription_state = 'concluida'
     OR r.transcription_lease_until > now()
     OR p_mode IS NULL OR p_mode NOT IN ('auto','manual','recuperar')
     OR (p_mode = 'recuperar' AND recovery IS NOT TRUE)
     OR (p_mode = 'auto' AND (r.transcription_attempts >= 5 OR r.transcription_next_at > now()
         OR (r.transcription_state = 'falhou' AND r.transcription_next_at IS NULL))) THEN
    RETURN QUERY SELECT false, NULL::uuid, to_jsonb(r); RETURN;
  END IF;
  UPDATE public.inspection_notes SET transcription_state = 'transcrevendo', transcription_error = NULL,
    transcription_attempts = CASE WHEN p_mode IN ('manual','recuperar') THEN 0 ELSE transcription_attempts END,
    transcription_next_at = NULL, transcription_lease_token = t,
    transcription_lease_until = now() + make_interval(mins => 10 * greatest(1, least(coalesce(p_segments,1), 6)))
  WHERE id = p_note RETURNING * INTO r;
  RETURN QUERY SELECT true, t, to_jsonb(r);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.inspection_note_transcription_claim(uuid,integer,text) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.inspection_note_transcription_claim(uuid,integer,text) TO authenticated, service_role;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.inspection_note_transcription_renew(p_note uuid, p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  UPDATE public.inspection_notes SET transcription_lease_until = now() + interval '10 minutes'
  WHERE id = p_note AND transcription_state = 'transcrevendo' AND transcription_lease_token = p_token
    AND transcription_lease_until > now() AND status NOT IN ('revisado','descartado')
    AND public.inspection_can_edit(inspection_id);
  RETURN FOUND;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.inspection_note_transcription_finish(
  p_note uuid, p_token uuid, p_transcript text, p_suggestion jsonb, p_error text, p_retryable boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.inspection_notes;
BEGIN
  SELECT * INTO r FROM public.inspection_notes WHERE id = p_note FOR UPDATE;
  IF NOT FOUND OR p_token IS NULL OR r.transcription_lease_token IS DISTINCT FROM p_token
     OR r.transcription_state IS DISTINCT FROM 'transcrevendo' OR r.transcription_lease_until <= now()
     THEN RETURN NULL; END IF;
  IF NOT public.inspection_can_edit(r.inspection_id) THEN
    RAISE EXCEPTION 'Vistoria concluída ou sem acesso para edição.' USING ERRCODE = '42501'; END IF;

  IF r.status IN ('descartado','revisado') OR r.transcript_original IS NOT NULL THEN
    UPDATE public.inspection_notes SET transcription_state = CASE WHEN transcript_original IS NULL THEN 'pendente' ELSE 'concluida' END,
      transcription_next_at = NULL, transcription_lease_token = NULL, transcription_lease_until = NULL
    WHERE id = p_note RETURNING * INTO r;
  ELSIF p_error IS NULL AND coalesce(btrim(p_transcript), '') <> '' THEN
    UPDATE public.inspection_notes SET transcript_original = p_transcript, suggestion = p_suggestion,
      status = CASE WHEN status = 'pendente_transcricao' THEN 'transcrito' ELSE status END,
      transcription_state = 'concluida', transcription_error = NULL, transcription_next_at = NULL,
      transcription_lease_token = NULL, transcription_lease_until = NULL
    WHERE id = p_note RETURNING * INTO r;
  ELSE
    UPDATE public.inspection_notes SET transcription_state = 'falhou',
      transcription_error = left(coalesce(p_error, 'O serviço não concluiu a transcrição.'), 200),
      transcription_attempts = transcription_attempts + CASE WHEN p_retryable THEN 0 ELSE 1 END,
      transcription_next_at = CASE WHEN p_retryable THEN now() + make_interval(secs => least(3600, 30 * power(2, least(transcription_attempts, 7))::int)) END,
      transcription_lease_token = NULL, transcription_lease_until = NULL
    WHERE id = p_note RETURNING * INTO r;
  END IF;
  RETURN to_jsonb(r);
END $$;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
