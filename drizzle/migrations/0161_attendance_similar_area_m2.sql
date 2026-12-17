-- Atendimentos: "área semelhante" compara só os valores, que agora ficam sempre em m².
-- A unidade (attendance_crm.area_unit) continua servindo apenas para exibir o card.
DO $migrate$
DECLARE f record; def text; next_def text; n integer := 0;
BEGIN
  FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public' AND p.proname = 'attendance_property_similar' AND p.prosrc ~ 'area_unit' LOOP
    def := pg_get_functiondef(f.oid);
    next_def := regexp_replace(def, 'attendance_crm\.area_unit\(p\)\s*=\s*attendance_crm\.area_unit\(m\)\s+AND\s+', '', 'g');
    IF next_def = def OR next_def ~ 'area_unit' THEN
      RAISE EXCEPTION 'attendance_property_similar: formato inesperado.';
    END IF;
    EXECUTE next_def;
    n := n + 1;
  END LOOP;
  IF n <> 1 THEN RAISE EXCEPTION 'attendance_property_similar: % rotinas com a comparação de unidade.', n; END IF;
END
$migrate$;
