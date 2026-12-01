-- Existing per-brand settings rows are the publication record; their audit trigger
-- stores before/after values and the signed-in administrator for every change.
CREATE FUNCTION public.site_panel_publish(_brand text, _expected timestamptz, _changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ns text;
DECLARE current_settings jsonb;
DECLARE proposed jsonb;
DECLARE current_revision timestamptz;
DECLARE next_revision timestamptz;
DECLARE previous_ids jsonb;
DECLARE next_ids jsonb;
DECLARE added text;
DECLARE eligible boolean;
BEGIN
  IF public.is_meta_reviewer() OR public.is_atendimentos_viewer()
    OR NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Acesso restrito à administração.' USING ERRCODE='42501';
  END IF;
  IF _brand NOT IN ('cordial','morar') OR _brand IS NULL OR _expected IS NULL
    OR jsonb_typeof(_changes) IS DISTINCT FROM 'object' OR octet_length(_changes::text)>80000 THEN
    RAISE EXCEPTION 'Configuração de site inválida.' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(_changes) AS field(key)
    WHERE key NOT IN (
      'visibility','about','brand','creci','email','hours','links','phone','tiktok','address',
      'banners','privacy','tagline','youtube','facebook','linkedin','whatsapp','homeTitle',
      'instagram','priceSteps','featuredMix','metaPixelId','searchTypes','featuredMode',
      'seoOverrides','quickSearches','gtmContainerId','heroPropertyId','socialImageUrl',
      'homeDescription','searchDefaultOrder','featuredPropertyIds','bingSiteVerification',
      'analyticsMeasurementId','googleSiteVerification','analyticsManualEventsOnly'
    )
  ) THEN
    RAISE EXCEPTION 'Campo de configuração desconhecido.' USING ERRCODE='22023';
  END IF;
  ns := _brand || '_site';
  EXECUTE format('SELECT content, updated_at FROM %I WHERE id=true FOR UPDATE',ns||'_settings')
    INTO STRICT current_settings,current_revision;
  IF current_revision IS DISTINCT FROM _expected THEN
    RETURN jsonb_build_object('conflict',true,'revision',current_revision);
  END IF;
  proposed := current_settings || _changes;
  IF proposed=current_settings THEN
    RETURN jsonb_build_object('conflict',false,'revision',current_revision);
  END IF;
  IF coalesce(proposed->>'featuredMode','recentes') NOT IN ('recentes','editorial')
    OR coalesce(proposed->>'searchDefaultOrder','recentes')
      NOT IN ('recentes','preco_asc','preco_desc','area_desc','codigo_asc','codigo_desc') THEN
    RAISE EXCEPTION 'Seleção ou ordem do site inválida.' USING ERRCODE='22023';
  END IF;
  previous_ids := coalesce(current_settings->'featuredPropertyIds','[]');
  next_ids := coalesce(proposed->'featuredPropertyIds','[]');
  IF jsonb_typeof(next_ids) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Seleção de destaques inválida.' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(next_ids)>9
    OR (SELECT count(value)<>count(DISTINCT value) FROM jsonb_array_elements_text(next_ids)) THEN
    RAISE EXCEPTION 'Seleção de destaques inválida.' USING ERRCODE='22023';
  END IF;
  -- Older selections may contain nine items. Positions 6–9 remain in the saved
  -- settings, and can only be promoted into one of the five public positions.
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(next_ids) WITH ORDINALITY AS i(id,n)
    WHERE n>5 AND id IS NOT NULL AND NOT previous_ids @> jsonb_build_array(id)
  ) THEN
    RAISE EXCEPTION 'Escolha até cinco destaques.' USING ERRCODE='22023';
  END IF;
  FOR added IN
    SELECT id FROM jsonb_array_elements_text(next_ids) WITH ORDINALITY AS n(id,pos)
      WHERE pos<=5 AND id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(previous_ids) WITH ORDINALITY p(previous_id,previous_pos)
          WHERE p.previous_pos<=5 AND p.previous_id=n.id
      )
    UNION
    SELECT proposed->>'heroPropertyId'
    WHERE proposed->>'heroPropertyId' IS NOT NULL
      AND proposed->>'heroPropertyId' IS DISTINCT FROM current_settings->>'heroPropertyId'
  LOOP
    IF added !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' THEN
      RAISE EXCEPTION 'Referência de destaque inválida.' USING ERRCODE='22023';
    END IF;
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I e
      WHERE e.public_id=$1 AND EXISTS (SELECT 1 FROM %I m WHERE m.public_id=e.public_id))',
      ns||'_eligible',ns||'_authorized_media') INTO eligible USING added::uuid;
    IF NOT eligible THEN
      RAISE EXCEPTION 'Um imóvel selecionado já não tem uma capa publicada nesta marca.' USING ERRCODE='22023';
    END IF;
  END LOOP;
  EXECUTE format('UPDATE %I SET content=$1,updated_at=clock_timestamp() WHERE id=true RETURNING updated_at',
      ns||'_settings') INTO next_revision USING proposed;
  RETURN jsonb_build_object('conflict',false,'revision',next_revision);
END $$;
REVOKE ALL ON FUNCTION public.site_panel_publish(text,timestamptz,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.site_panel_publish(text,timestamptz,jsonb) TO authenticated;

--> statement-breakpoint
-- Compare numeric chunks by significant length and digits, avoiding casts and
-- overflow when a public reference contains a long number or several separators.
CREATE FUNCTION public.site_reference_sort_key(_reference text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path=pg_catalog AS $$
  SELECT string_agg(
    CASE WHEN m[1] ~ '^[0-9]+$'
      THEN '0' || lpad(length(n.digits)::text,6,'0') || n.digits
      ELSE '1' || lower(m[1]) END,
    chr(31) ORDER BY x.ordinality)
  FROM regexp_matches(btrim(_reference), '[0-9]+|[^0-9]+','g') WITH ORDINALITY AS x(m,ordinality)
  CROSS JOIN LATERAL (SELECT coalesce(nullif(ltrim(m[1],'0'),''),'0') AS digits) n
$$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.cordial_site_search(f jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH area_filtered AS MATERIALIZED (SELECT d.*, p.created_at AS registered_at,
  CASE WHEN f->>'ordem' IN ('codigo_asc','codigo_desc') THEN public.site_reference_sort_key(d.public_reference) END AS code_key,
  CASE f->>'areaTipo' WHEN 'util' THEN d.area_util WHEN 'total' THEN d.area_total WHEN 'terreno' THEN d.area_terreno ELSE d.area_construida END selected_area FROM public.cordial_site_filtered(f) d JOIN public.properties p ON p.id=d.property_id), paged AS MATERIALIZED (
 SELECT public_id,row_number() OVER (ORDER BY
 CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_asc' THEN code_key END COLLATE "C" ASC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_desc' THEN code_key END COLLATE "C" DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id) AS result_order FROM area_filtered
 ORDER BY CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_asc' THEN code_key END COLLATE "C" ASC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_desc' THEN code_key END COLLATE "C" DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id
 LIMIT 12 OFFSET (greatest(1,least(10000,coalesce((f->>'pagina')::int,1)))-1)*12
), page_documents AS (
 SELECT p.result_order,d.document - 'description' || jsonb_build_object('description','') AS document
 FROM paged p JOIN public.cordial_site_documents d ON d.public_id=p.public_id
)
SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(document ORDER BY result_order) FROM page_documents),'[]'::jsonb),'total',(SELECT count(*) FROM area_filtered),'page',greatest(1,least(10000,coalesce((f->>'pagina')::int,1))),'pageSize',12)
$function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.morar_site_search(f jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH area_filtered AS MATERIALIZED (SELECT d.*, p.created_at AS registered_at,
  CASE WHEN f->>'ordem' IN ('codigo_asc','codigo_desc') THEN public.site_reference_sort_key(d.public_reference) END AS code_key,
  CASE f->>'areaTipo' WHEN 'util' THEN d.area_util WHEN 'total' THEN d.area_total WHEN 'terreno' THEN d.area_terreno ELSE d.area_construida END selected_area FROM public.morar_site_filtered(f) d JOIN public.properties p ON p.id=d.property_id), paged AS MATERIALIZED (
 SELECT public_id,row_number() OVER (ORDER BY
 CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_asc' THEN code_key END COLLATE "C" ASC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_desc' THEN code_key END COLLATE "C" DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id) AS result_order FROM area_filtered
 ORDER BY CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_asc' THEN code_key END COLLATE "C" ASC NULLS LAST,
 CASE WHEN f->>'ordem'='codigo_desc' THEN code_key END COLLATE "C" DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id
 LIMIT 12 OFFSET (greatest(1,least(10000,coalesce((f->>'pagina')::int,1)))-1)*12
), page_documents AS (
 SELECT p.result_order,d.document - 'description' || jsonb_build_object('description','') AS document
 FROM paged p JOIN public.morar_site_documents d ON d.public_id=p.public_id
)
SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(document ORDER BY result_order) FROM page_documents),'[]'::jsonb),'total',(SELECT count(*) FROM area_filtered),'page',greatest(1,least(10000,coalesce((f->>'pagina')::int,1))),'pageSize',12)
$function$
;

--> statement-breakpoint
CREATE FUNCTION public.site_panel_find_properties(_brand text,_query text,_ids uuid[] DEFAULT '{}')
RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ns text;
DECLARE term text := lower(btrim(coalesce(_query,'')));
BEGIN
  IF public.is_meta_reviewer() OR public.is_atendimentos_viewer()
    OR NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Acesso restrito à administração.' USING ERRCODE='42501';
  END IF;
  IF _brand NOT IN ('cordial','morar') OR _brand IS NULL OR char_length(term)>100
      OR coalesce(cardinality(_ids),0)>20 THEN
    RAISE EXCEPTION 'Consulta de destaque inválida.' USING ERRCODE='22023';
  END IF;
  ns := _brand||'_site';
  RETURN QUERY EXECUTE format('
    SELECT d.document FROM %I d JOIN properties p ON p.id=d.property_id
    WHERE d.photo_count>0 AND (
      d.public_id=ANY($2) OR ($1<>'''' AND strpos(
        lower(concat_ws('' '',d.public_reference,d.tipo,d.cidade,d.bairro,p.logradouro,p.numero)),$1
      )>0)
    )
    ORDER BY (lower(d.public_reference)=$1) DESC NULLS LAST, p.created_at DESC NULLS LAST, d.public_id
    LIMIT 24',ns||'_documents')
  USING term, _ids;
END $$;
REVOKE ALL ON FUNCTION public.site_panel_find_properties(text,text,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.site_panel_find_properties(text,text,uuid[]) TO authenticated;
