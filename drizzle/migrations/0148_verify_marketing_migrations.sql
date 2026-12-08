-- Read-only catalog verification after 0146_meta_ad_pause_intents and 0147_marketing_financial_scope.
-- No DDL and no data changes.
DO $$
BEGIN
  IF to_regclass('public.meta_ad_pause_intents') IS NULL THEN
    RAISE EXCEPTION 'public.meta_ad_pause_intents is missing';
  END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = to_regclass('public.meta_ad_pause_intents')) THEN
    RAISE EXCEPTION 'RLS is not enabled on public.meta_ad_pause_intents';
  END IF;
  IF to_regprocedure('public.marketing_actor_can_act(uuid,text,text)') IS NULL THEN
    RAISE EXCEPTION 'public.marketing_actor_can_act(uuid,text,text) is missing';
  END IF;
  IF to_regprocedure('public.marketing_campaigns_safe(text,date,date,integer,integer,text,text,text,uuid,text,date,date,boolean)') IS NULL THEN
    RAISE EXCEPTION 'public.marketing_campaigns_safe(...) is missing';
  END IF;
  IF to_regprocedure('public.google_marketing_overview(text,text,date,date,text,text,integer,integer,text)') IS NULL THEN
    RAISE EXCEPTION 'public.google_marketing_overview(...) is missing';
  END IF;
END $$;