-- A photo file named like "full...jpg" is not a folder escape. Only an absolute URL or
-- ".." used as a path segment is refused; every other publication rule stays untouched.
DO $fix$
DECLARE
  old_rule constant text := '(^https?:|\.\.)';
  new_rule constant text := '(^https?:|(^|/)\.\.(/|$))';
  target text;
  definition text;
BEGIN
  FOREACH target IN ARRAY ARRAY['cordial_site_legacy_photo_media', 'morar_site_legacy_photo_media'] LOOP
    definition := pg_get_viewdef(format('public.%I', target)::regclass, true);
    IF strpos(definition, old_rule) = 0 THEN
      RAISE EXCEPTION 'Regra de caminho não encontrada em %', target;
    END IF;
    EXECUTE format('CREATE OR REPLACE VIEW public.%I WITH (security_invoker=true) AS %s',
      target, replace(definition, old_rule, new_rule));
  END LOOP;

  FOREACH target IN ARRAY ARRAY[
    'public.owned_photo_capture(uuid,text,boolean)',
    'public.cordial_site_prepare_video(uuid)'
  ] LOOP
    definition := pg_get_functiondef(target::regprocedure);
    IF strpos(definition, old_rule) = 0 THEN
      RAISE EXCEPTION 'Regra de caminho não encontrada em %', target;
    END IF;
    EXECUTE replace(definition, old_rule, new_rule);
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v' AND strpos(pg_get_viewdef(c.oid), old_rule) > 0
  ) OR EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND strpos(p.prosrc, old_rule) > 0
  ) THEN
    RAISE EXCEPTION 'A regra antiga de caminho ainda existe em algum objeto público';
  END IF;
END
$fix$;
