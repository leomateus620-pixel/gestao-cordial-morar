DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = to_regclass('public.google_ad_drafts') AND c.relrowsecurity) THEN
    RAISE EXCEPTION 'public.google_ad_drafts ausente ou sem RLS';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = to_regclass('public.google_ad_commands') AND c.relrowsecurity) THEN
    RAISE EXCEPTION 'public.google_ad_commands ausente ou sem RLS';
  END IF;
  IF to_regprocedure('public.google_ad_save_draft(uuid,uuid,text,text,uuid,integer,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'public.google_ad_save_draft(uuid,uuid,text,text,uuid,integer,jsonb) ausente';
  END IF;
  IF to_regprocedure('public.google_ad_begin_creation(uuid,uuid,integer,uuid)') IS NULL THEN
    RAISE EXCEPTION 'public.google_ad_begin_creation(uuid,uuid,integer,uuid) ausente';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets b WHERE b.id = 'google-ad-drafts' AND b.public IS FALSE) THEN
    RAISE EXCEPTION 'bucket privado google-ad-drafts ausente';
  END IF;
END $$;