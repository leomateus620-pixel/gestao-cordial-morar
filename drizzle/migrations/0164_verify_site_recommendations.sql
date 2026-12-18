DO $verify$
DECLARE
  candidates regprocedure := 'public.site_recommendation_candidates(text,jsonb,jsonb,uuid[],uuid[])'::regprocedure;
  report regprocedure := 'site_audience.rank_pages(text,text,timestamptz,timestamptz,integer,integer)'::regprocedure;
  kinds text;
  k text;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_proc WHERE oid=candidates AND NOT prosecdef
    AND provolatile='s' AND proretset AND md5(prosrc)='57553c4f8007acdd011e6eb997216992')
    OR has_function_privilege('anon',candidates,'EXECUTE')
    OR has_function_privilege('authenticated',candidates,'EXECUTE')
    OR NOT has_function_privilege('service_role',candidates,'EXECUTE') THEN
    RAISE EXCEPTION 'RPC ou privilégios de recomendações incompatíveis com 0163';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_proc WHERE oid=report AND NOT prosecdef
    AND provolatile='s' AND prorettype='jsonb'::regtype AND md5(prosrc)='1f1e247087b7215e44a16838ebfbdfd9')
    OR has_function_privilege('anon',report,'EXECUTE')
    OR has_function_privilege('authenticated',report,'EXECUTE')
    OR has_function_privilege('service_role',report,'EXECUTE') THEN
    RAISE EXCEPTION 'Relatório ou privilégios de audiência incompatíveis com 0163';
  END IF;
  SELECT pg_get_constraintdef(oid) INTO kinds FROM pg_catalog.pg_constraint
    WHERE conrelid='site_audience.events'::regclass AND conname='events_kind_check' AND convalidated;
  FOREACH k IN ARRAY ARRAY['shown','open','dismiss','control','eligible','insufficient','inventory','fallback','model','deterministic'] LOOP
    IF kinds IS NULL OR strpos(kinds,quote_literal('recommendation_'||k))=0 THEN
      RAISE EXCEPTION 'Vocabulário de audiência incompleto em 0163: %', k;
    END IF;
  END LOOP;
END
$verify$;