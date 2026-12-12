DO $verify$
DECLARE
  fn regprocedure := to_regprocedure('site_audience.engagement(text,text,timestamptz,timestamptz,timestamptz,timestamptz,integer,integer)');
BEGIN
  IF fn IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc
    WHERE oid = fn AND prorettype = 'jsonb'::regtype AND NOT prosecdef
      AND provolatile = 's' AND pg_catalog.md5(prosrc) = '39b62bae590fed22e83af3c06259c317'
  ) THEN
    RAISE EXCEPTION 'Função da jornada de audiência incompatível com 0154';
  END IF;
  IF has_function_privilege('anon',fn,'EXECUTE')
     OR has_function_privilege('authenticated',fn,'EXECUTE')
     OR has_function_privilege('service_role',fn,'EXECUTE') THEN
    RAISE EXCEPTION 'A função interna não pode ter execução direta';
  END IF;
END
$verify$;