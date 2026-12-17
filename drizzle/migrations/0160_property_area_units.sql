-- Unidade de área (m² ou ha): os valores de área ficam sempre em m²; a unidade
-- serve só para exibição. Nenhum valor ou unidade existente é alterado aqui.
SELECT set_config('gestao.area_checksum',
  (SELECT md5(coalesce(string_agg(md5(to_jsonb(ARRAY[area_principal, area_total, area_util, area_construida, area_terreno, area_privativa])::text
    || coalesce(area_total_unidade,'') || '|' || coalesce(area_construida_unidade,'') || '|' || coalesce(area_terreno_unidade,'') || '|' || coalesce(area_privativa_unidade,'')), '' ORDER BY id), ''))
   FROM public.properties), true);
--> statement-breakpoint
ALTER TABLE public.properties
  ADD COLUMN area_principal_unidade text,
  ADD COLUMN area_util_unidade text;
--> statement-breakpoint
ALTER TABLE public.properties
  ADD CONSTRAINT properties_area_principal_unidade_check CHECK (area_principal_unidade IS NULL OR area_principal_unidade IN ('m2','ha')),
  ADD CONSTRAINT properties_area_util_unidade_check CHECK (area_util_unidade IS NULL OR area_util_unidade IN ('m2','ha')),
  ADD CONSTRAINT properties_area_total_unidade_check CHECK (area_total_unidade IS NULL OR area_total_unidade IN ('m2','ha')) NOT VALID,
  ADD CONSTRAINT properties_area_construida_unidade_check CHECK (area_construida_unidade IS NULL OR area_construida_unidade IN ('m2','ha')) NOT VALID,
  ADD CONSTRAINT properties_area_terreno_unidade_check CHECK (area_terreno_unidade IS NULL OR area_terreno_unidade IN ('m2','ha')) NOT VALID,
  ADD CONSTRAINT properties_area_privativa_unidade_check CHECK (area_privativa_unidade IS NULL OR area_privativa_unidade IN ('m2','ha')) NOT VALID;
--> statement-breakpoint
COMMENT ON COLUMN public.properties.area_principal_unidade IS 'Unidade de exibição (m2 ou ha; vazio = m2). O valor de area_principal fica sempre em m².';
--> statement-breakpoint
COMMENT ON COLUMN public.properties.area_util_unidade IS 'Unidade de exibição (m2 ou ha; vazio = m2). O valor de area_util fica sempre em m².';
--> statement-breakpoint
-- Campo público que recebe a área principal quando nenhuma das quatro áreas foi informada.
CREATE FUNCTION public.site_area_slot(_tipo text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT CASE
    WHEN coalesce(_tipo,'') ~* 'terreno' THEN 'terreno'
    WHEN coalesce(_tipo,'') ~* 'constru' THEN 'construida'
    WHEN coalesce(_tipo,'') ~* '(privativa|[uúÚ]til)' THEN 'util'
    ELSE 'total' END
$fn$;
--> statement-breakpoint
-- Área pública em m² de um dos quatro campos dos sites (util, total, construida, terreno).
CREATE FUNCTION public.site_area_value(p public.properties, _slot text) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT CASE WHEN v >= 0 THEN v END FROM (SELECT CASE
    WHEN coalesce(p.area_util, p.area_total, p.area_construida, p.area_terreno) IS NOT NULL THEN
      CASE _slot WHEN 'util' THEN p.area_util WHEN 'total' THEN p.area_total
        WHEN 'construida' THEN p.area_construida WHEN 'terreno' THEN p.area_terreno END
    WHEN public.site_area_slot(p.area_tipo) = _slot THEN p.area_principal END AS v) x
$fn$;
--> statement-breakpoint
-- Unidade de exibição da mesma área: 'ha' só quando gravada; vazio conta como m².
CREATE FUNCTION public.site_area_unit(p public.properties, _slot text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT CASE
    WHEN public.site_area_value(p, _slot) IS NULL THEN NULL
    WHEN lower(btrim(coalesce(CASE
      WHEN coalesce(p.area_util, p.area_total, p.area_construida, p.area_terreno) IS NOT NULL THEN
        CASE _slot WHEN 'util' THEN p.area_util_unidade WHEN 'total' THEN p.area_total_unidade
          WHEN 'construida' THEN p.area_construida_unidade WHEN 'terreno' THEN p.area_terreno_unidade END
      ELSE p.area_principal_unidade END, ''))) = 'ha' THEN 'ha'
    ELSE 'm2' END
$fn$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.site_area_slot(text), public.site_area_value(public.properties, text), public.site_area_unit(public.properties, text) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.site_area_slot(text), public.site_area_value(public.properties, text), public.site_area_unit(public.properties, text) TO service_role, public_bot_owner;
--> statement-breakpoint
DO $migrate$
DECLARE
  brand text; def text; next_def text; n integer;
  areas_doc constant text := '''areas'', jsonb_build_object(''util'', e.area_util, ''total'', e.area_total, ''construida'', e.area_construida, ''terreno'', e.area_terreno)';
  units_doc constant text := ', ''areaUnits'', ( SELECT jsonb_build_object(''util'', public.site_area_unit(unit_source.*, ''util''::text), ''total'', public.site_area_unit(unit_source.*, ''total''::text), ''construida'', public.site_area_unit(unit_source.*, ''construida''::text), ''terreno'', public.site_area_unit(unit_source.*, ''terreno''::text)) FROM public.properties unit_source WHERE unit_source.id = e.property_id)';
  from_pat text;
BEGIN
  -- Catálogo interno: as duas unidades novas entram ao final.
  def := pg_get_viewdef('public.properties_catalog'::regclass, true);
  from_pat := '(\s+FROM (?:public\.)?properties p\s+CROSS JOIN LATERAL property_catalog_internal\.owned_states)';
  SELECT count(*) INTO n FROM regexp_matches(def, from_pat, 'g');
  IF n <> 1 THEN RAISE EXCEPTION 'properties_catalog: formato inesperado (%).', n; END IF;
  next_def := regexp_replace(def, from_pat, E',\n    p.area_principal_unidade,\n    p.area_util_unidade' || '\1');
  EXECUTE 'CREATE OR REPLACE VIEW public.properties_catalog WITH (security_invoker=true) AS ' || next_def;

  FOREACH brand IN ARRAY ARRAY['cordial','morar'] LOOP
    -- Imóveis no ar: áreas sempre em m², sem a conferência manual e sem multiplicar.
    -- As colunas da visão não mudam: ela é o tipo de retorno das buscas dos sites.
    def := pg_get_viewdef(format('public.%I', brand || '_site_eligible')::regclass, true);
    IF brand = 'cordial' THEN
      next_def := regexp_replace(def,
        'CASE\s+WHEN s\.area_units_confirmed THEN p\.area_(util|total|construida|terreno)\s+ELSE NULL::numeric\s+END AS area_\1',
        'public.site_area_value(p.*, ''\1''::text) AS area_\1', 'g');
    ELSE
      next_def := regexp_replace(def,
        '(?:public\.)?morar_site_area_m2\(p\.area_(util|total|construida|terreno), [^()]*\) AS area_\1',
        'public.site_area_value(p.*, ''\1''::text) AS area_\1', 'g');
    END IF;
    SELECT count(*) INTO n FROM regexp_matches(next_def, 'public\.site_area_value\(p\.\*, ''(util|total|construida|terreno)''::text\) AS area_\1', 'g');
    IF n <> 4 OR next_def ~ 'area_units_confirmed|morar_site_area_m2' THEN
      RAISE EXCEPTION '%_site_eligible: áreas em formato inesperado (%).', brand, n;
    END IF;
    EXECUTE format('CREATE OR REPLACE VIEW public.%I WITH (security_invoker=true) AS ', brand || '_site_eligible') || next_def;

    -- Documento público: a unidade de exibição viaja ao lado de cada área.
    def := pg_get_viewdef(format('public.%I', brand || '_site_documents')::regclass, true);
    IF position(areas_doc IN def) = 0 OR position('areaUnits' IN def) > 0 THEN
      RAISE EXCEPTION '%_site_documents: áreas em formato inesperado.', brand;
    END IF;
    EXECUTE format('CREATE OR REPLACE VIEW public.%I WITH (security_invoker=true) AS ', brand || '_site_documents')
      || replace(def, areas_doc, areas_doc || units_doc);
  END LOOP;

  -- Link de seleção: unidade da área principal.
  def := pg_get_functiondef('public.shared_selection_public(text)'::regprocedure);
  IF position('''area'', p.area_principal,' IN def) = 0 THEN RAISE EXCEPTION 'shared_selection_public: formato inesperado.'; END IF;
  EXECUTE replace(def, '''area'', p.area_principal,',
    '''area'', p.area_principal, ''areaUnit'', CASE WHEN p.area_principal_unidade = ''ha'' THEN ''ha'' ELSE ''m2'' END,');

  -- Histórico: mudanças de unidade passam a ser registradas (ao final, sem renumerar os demais).
  def := pg_get_functiondef('public.property_history_fields()'::regprocedure);
  IF position('(''local_chave'',''dados_privados'')' IN def) = 0 THEN RAISE EXCEPTION 'property_history_fields: formato inesperado.'; END IF;
  EXECUTE replace(def, '(''local_chave'',''dados_privados'')',
    '(''local_chave'',''dados_privados''),' || E'\n'
    || '  (''area_principal_unidade'',''caracteristicas''),(''area_total_unidade'',''caracteristicas''),(''area_util_unidade'',''caracteristicas''),' || E'\n'
    || '  (''area_construida_unidade'',''caracteristicas''),(''area_terreno_unidade'',''caracteristicas''),(''area_privativa_unidade'',''caracteristicas'')');

  -- Anúncio do cadastro: só a unidade "ha" entra no conteúdo, para não invalidar anúncios já aprovados.
  def := pg_get_functiondef('public.property_registration_ad_content(public.properties)'::regprocedure);
  IF position('''publish_targets'',''registration_ad'')' IN def) = 0 THEN RAISE EXCEPTION 'property_registration_ad_content: formato inesperado.'; END IF;
  EXECUTE replace(def, '''publish_targets'',''registration_ad'')',
    '''publish_targets'',''registration_ad'')' || E'\n'
    || '    OR (key IN (''area_principal_unidade'',''area_total_unidade'',''area_util_unidade'',''area_construida_unidade'',''area_terreno_unidade'') AND value = ''"ha"''::jsonb)');
END
$migrate$;
--> statement-breakpoint
-- Atendimentos: a unidade exibida é a da área principal (ha) ou m².
CREATE OR REPLACE FUNCTION attendance_crm.area_unit(p public.properties_catalog)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN lower(btrim(coalesce(p.area_principal_unidade, CASE lower(p.area_tipo)
    WHEN 'terreno' THEN p.area_terreno_unidade WHEN 'total' THEN p.area_total_unidade
    WHEN 'privativa' THEN p.area_privativa_unidade WHEN 'construida' THEN p.area_construida_unidade
    WHEN 'construído' THEN p.area_construida_unidade END, ''))) = 'ha' THEN 'ha' ELSE 'm²' END
$function$;
--> statement-breakpoint
COMMENT ON COLUMN public.cordial_site_publications.area_units_confirmed IS 'DEPRECATED: a área pública sai sempre em m² por site_area_value; a conferência manual não é mais usada.';
--> statement-breakpoint
COMMENT ON COLUMN public.morar_site_publications.area_units_confirmed IS 'DEPRECATED: a área pública sai sempre em m² por site_area_value; a conferência manual não é mais usada.';
--> statement-breakpoint
COMMENT ON FUNCTION public.morar_site_area_m2(numeric, text, boolean) IS 'DEPRECATED: substituída por site_area_value (valores já gravados em m²).';
--> statement-breakpoint
DO $verify$
DECLARE missing text; after_sum text;
BEGIN
  SELECT md5(coalesce(string_agg(md5(to_jsonb(ARRAY[area_principal, area_total, area_util, area_construida, area_terreno, area_privativa])::text
    || coalesce(area_total_unidade,'') || '|' || coalesce(area_construida_unidade,'') || '|' || coalesce(area_terreno_unidade,'') || '|' || coalesce(area_privativa_unidade,'')), '' ORDER BY id), ''))
    INTO after_sum FROM public.properties;
  IF after_sum IS DISTINCT FROM current_setting('gestao.area_checksum', true) THEN
    RAISE EXCEPTION 'Valores ou unidades de área existentes mudaram.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.properties WHERE area_principal_unidade IS NOT NULL OR area_util_unidade IS NOT NULL) THEN
    RAISE EXCEPTION 'Unidade preenchida em imóvel existente.';
  END IF;
  SELECT string_agg(t || '.' || c, ', ') INTO missing FROM (VALUES
    ('properties_catalog','area_principal_unidade'),('properties_catalog','area_util_unidade')) v(t, c)
  WHERE NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = format('public.%I', t)::regclass AND a.attname = c AND NOT a.attisdropped);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Colunas ausentes: %', missing; END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN ('properties_catalog','cordial_site_eligible','morar_site_eligible','cordial_site_documents','morar_site_documents')
      AND coalesce(c.reloptions::text, '') NOT LIKE '%security_invoker=true%') THEN
    RAISE EXCEPTION 'Visão sem security_invoker.';
  END IF;
  IF pg_get_viewdef('public.cordial_site_documents'::regclass) NOT LIKE '%areaUnits%'
    OR pg_get_viewdef('public.morar_site_documents'::regclass) NOT LIKE '%areaUnits%' THEN
    RAISE EXCEPTION 'Documento público sem areaUnits.';
  END IF;
END
$verify$;
