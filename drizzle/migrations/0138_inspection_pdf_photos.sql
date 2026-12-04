-- O bucket compartilhado continua privado. O limite individual de captura é verificado no registro.
UPDATE storage.buckets SET file_size_limit = 104857600 WHERE id = 'inspection-media';
--> statement-breakpoint
CREATE TABLE public.inspection_pdf_photo_copies (
  media_id uuid NOT NULL REFERENCES public.inspection_media(id) ON DELETE CASCADE,
  profile text NOT NULL,
  source_version text NOT NULL,
  jpeg_base64 text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND length(jpeg_base64) = 4 * ((byte_size + 2) / 3)),
  prepared_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, profile)
);
ALTER TABLE public.inspection_pdf_photo_copies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inspection_pdf_photo_copies FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inspection_pdf_photo_copies TO service_role;
CREATE POLICY meta_reviewer_block ON public.inspection_pdf_photo_copies AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.inspection_pdf_photo_copies AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
--> statement-breakpoint
-- O servidor já autorizou a leitura do snapshot. Só devolve tamanhos e identidade da fonte.
CREATE FUNCTION public.inspection_pdf_photo_manifest(p_inspection uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(m.id, jsonb_build_object('source', s.token, 'sizes',
    (SELECT coalesce(jsonb_object_agg(c.profile, c.byte_size), '{}'::jsonb)
       FROM public.inspection_pdf_photo_copies c WHERE c.media_id = m.id AND c.source_version = s.token))), '{}'::jsonb)
  FROM public.inspection_media m
  LEFT JOIN storage.objects o ON o.bucket_id = 'inspection-media' AND o.name = m.storage_path
  CROSS JOIN LATERAL (SELECT CASE WHEN o.id IS NOT NULL THEN concat_ws(':', o.id, o.version, o.metadata->>'eTag', o.updated_at) END AS token) s
  WHERE m.inspection_id = p_inspection AND m.status = 'confirmada'
$$;
REVOKE ALL ON FUNCTION public.inspection_pdf_photo_manifest(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.inspection_pdf_photo_manifest(uuid) TO service_role;
--> statement-breakpoint
DO $$ BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL THEN
    PERFORM cron.schedule('inspection-pdf-cache-expire','37 * * * *',
      'DELETE FROM public.inspection_pdf_photo_copies WHERE prepared_at < now() - interval ''3 days''');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='inspection-media' AND NOT public AND file_size_limit=104857600)
    THEN RAISE EXCEPTION 'Bucket privado inspection-media com limite de 100 MiB obrigatório'; END IF;
END $$;
