-- One ordered list. Position zero projects to the existing attendance columns.
-- Position five remains available only to preserve an existing six-link selection.
ALTER TABLE attendance_crm.alternatives RENAME TO property_links;
ALTER TABLE attendance_crm.property_links DROP CONSTRAINT alternatives_position_check;
ALTER TABLE attendance_crm.property_links ADD CHECK (position BETWEEN 0 AND 5);

UPDATE attendance_crm.property_links l SET position = 0
FROM public.attendances a WHERE l.attendance_id = a.id AND l.property_id = a.imovel_id;
INSERT INTO attendance_crm.property_links(attendance_id, property_id, position)
SELECT a.id, p.id, 0
FROM public.attendances a LEFT JOIN public.properties p ON p.id = a.imovel_id
WHERE (a.imovel_id IS NOT NULL OR nullif(btrim(a.imovel_ref), '') IS NOT NULL)
  AND NOT EXISTS (SELECT FROM attendance_crm.property_links l WHERE l.attendance_id = a.id AND l.position = 0);
--> statement-breakpoint
-- This function owner has no login or RLS bypass. It inherits authenticated
-- policies, and only the CRM RPCs can use its private link write privileges.
CREATE ROLE attendance_crm_link_writer NOLOGIN INHERIT NOBYPASSRLS;
GRANT authenticated TO attendance_crm_link_writer WITH INHERIT TRUE, SET FALSE;
GRANT attendance_crm_link_writer TO CURRENT_USER;
GRANT USAGE, CREATE ON SCHEMA public TO attendance_crm_link_writer;
REVOKE ALL ON attendance_crm.property_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON attendance_crm.property_links TO attendance_crm_link_writer;
--> statement-breakpoint
-- Code-like tokens in legacy fields or advertisement titles must respect the
-- same scope as their official code columns.
CREATE FUNCTION attendance_crm.scoped_text(p public.properties_catalog, value text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT CASE WHEN EXISTS (
    SELECT FROM (VALUES (p.codigo_cordial,'cordial'::text),(p.codigo_morar,'morar'::text)) code(raw,brand)
    WHERE nullif(btrim(code.raw),'') IS NOT NULL
      AND (code.brand = ANY(p.providers) AND public.current_user_has_notification_agency_access(code.brand)) IS NOT TRUE
      AND (lower(btrim(value)) = lower(btrim(code.raw)) OR
        (btrim(code.raw) ~ '^[0-9]+$' AND btrim(code.raw) = ANY(regexp_split_to_array(value,'[^0-9]+'))))
    ) THEN NULL ELSE value END
$$;

CREATE FUNCTION attendance_crm.title(p public.properties_catalog)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(nullif(attendance_crm.scoped_text(p,p.nome_empreendimento),''), nullif(attendance_crm.scoped_text(p,p.seo_titulo),''), nullif(p.tipo,''), 'Imóvel')
$$;

CREATE FUNCTION attendance_crm.visible_codes(p public.properties_catalog)
RETURNS TABLE(code text, brand text, priority int)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH official AS (
    SELECT nullif(btrim(v.code), '') AS code, v.brand, v.priority,
      v.brand = ANY(p.providers) AND public.current_user_has_notification_agency_access(v.brand) AS visible
    FROM (VALUES (p.codigo_cordial,'cordial'::text,1),(p.codigo_morar,'morar'::text,2)) v(code,brand,priority)
  )
  SELECT o.code,o.brand,o.priority FROM official o WHERE o.visible AND o.code IS NOT NULL
  UNION ALL
  SELECT btrim(v.value), NULL::text, v.priority
  FROM (VALUES (p.codigo,3),(p.referencia,4),(p.source_property_id,5)) v(value,priority)
  WHERE nullif(btrim(v.value),'') IS NOT NULL
    AND CASE WHEN p.carteira = 'ambas' THEN
          public.current_user_has_notification_agency_access('cordial') AND public.current_user_has_notification_agency_access('morar')
        ELSE p.carteira IN ('cordial','morar') AND public.current_user_has_notification_agency_access(p.carteira)
        END
    -- An imported reference cannot reintroduce an official code withheld by scope.
    AND attendance_crm.scoped_text(p,v.value) IS NOT NULL
$$;

CREATE FUNCTION attendance_crm.display_code(p public.properties_catalog, p_agency text)
RETURNS TABLE(code text, brand text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT c.code,c.brand
  FROM attendance_crm.visible_codes(p) c
  WHERE (c.brand = p_agency OR (p_agency = 'ambas' AND c.brand IS NOT NULL))
     OR (c.brand IS NULL AND c.priority = 3)
  ORDER BY c.priority LIMIT 1
$$;

CREATE OR REPLACE FUNCTION attendance_crm.code(p public.properties_catalog, p_agency text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT d.code FROM attendance_crm.display_code(p,p_agency) d
$$;

CREATE OR REPLACE FUNCTION attendance_crm.card(p public.properties_catalog, p_agency text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object('id', p.id, 'code', d.code, 'codeBrand', d.brand, 'type', p.tipo,
    'title', attendance_crm.title(p),
    'operation', p.operacao, 'price', CASE WHEN p.valor_modo = 'fixo' AND p.valor > 0 THEN p.valor END,
    'district', attendance_crm.scoped_text(p,p.bairro), 'city', attendance_crm.scoped_text(p,p.cidade), 'area', nullif(p.area_principal,0), 'unit', attendance_crm.area_unit(p),
    'rooms', p.dormitorios, 'parking', p.vagas, 'coverPath', (SELECT coalesce(i.processed_storage_path, i.storage_path)
      FROM public.property_images i WHERE i.property_id = p.id AND NOT coalesce(i.pending_remote_delete,false)
      ORDER BY i.position, i.id LIMIT 1))
  FROM (SELECT 1) one LEFT JOIN LATERAL attendance_crm.display_code(p,p_agency) d ON true
$$;

CREATE FUNCTION attendance_crm.principal_fields(p public.properties_catalog, p_agency text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'imovel_id', p.id, 'imovel_ref', p.id::text, 'imovel_codigo', attendance_crm.code(p,p_agency),
    'imovel_descricao', attendance_crm.title(p),
    'imovel_endereco', nullif(btrim(attendance_crm.scoped_text(p,p.localizacao_exibida)),''),
    'imovel_bairro', attendance_crm.scoped_text(p,p.bairro), 'imovel_cidade', attendance_crm.scoped_text(p,p.cidade),
    'imovel_tipo', p.tipo, 'imovel_valor', CASE WHEN p.valor_modo='fixo' AND p.valor>0 THEN p.valor END
  )
$$;

CREATE FUNCTION attendance_crm.search_page(p_agency text, p_purpose text, p_term text, p_id uuid, p_offset int, p_limit int)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH term AS (
    SELECT regexp_replace(lower(btrim(left(coalesce(p_term,''),120))), '^c[óo]d(igo)?[.:]?[[:space:]]+([0-9]+)$', '\2') AS value
  ), page AS (
    SELECT p AS property, match.code AS matched_code, match.brand AS matched_brand, match.exact
    FROM attendance_crm.catalog(p_agency,p_purpose) p
    CROSS JOIN term t
    LEFT JOIN LATERAL (
      SELECT c.code,c.brand, lower(c.code) = t.value AS exact
      FROM attendance_crm.visible_codes(p) c
      WHERE t.value <> '' AND strpos(lower(c.code), t.value) > 0
      ORDER BY (lower(c.code) = t.value) DESC, (c.brand = p_agency) DESC NULLS LAST, c.priority
      LIMIT 1
    ) match ON true
    WHERE (p_id IS NULL OR p.id = p_id)
      AND (t.value = '' OR match.code IS NOT NULL OR
      (t.value !~ '^[0-9]+$' AND strpos(lower(concat_ws(' ',p.tipo,attendance_crm.scoped_text(p,p.nome_empreendimento),
        attendance_crm.scoped_text(p,p.seo_titulo),attendance_crm.scoped_text(p,p.localizacao_exibida),
        attendance_crm.scoped_text(p,p.bairro),attendance_crm.scoped_text(p,p.cidade))), t.value) > 0))
    ORDER BY match.exact DESC NULLS LAST, p.created_at DESC, p.id
    OFFSET greatest(0,least(coalesce(p_offset,0),10000))
    LIMIT greatest(1,least(p_limit,25))
  )
  SELECT attendance_crm.card(property,p_agency) ||
    CASE WHEN exact AND matched_brand IS NOT NULL THEN
      jsonb_build_object('matchedCode', matched_code, 'matchedBrand', matched_brand)
    ELSE '{}'::jsonb END
  FROM page
  ORDER BY exact DESC NULLS LAST, (property).created_at DESC, (property).id
$$;

CREATE OR REPLACE FUNCTION public.attendance_property_search(p_agency text, p_purpose text, p_term text DEFAULT '', p_id uuid DEFAULT NULL)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM attendance_crm.search_page(p_agency,p_purpose,p_term,p_id,0,24)
$$;

CREATE FUNCTION public.attendance_property_search_page(p_agency text, p_purpose text, p_term text, p_offset int)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM attendance_crm.search_page(p_agency,p_purpose,p_term,NULL,p_offset,25)
$$;
--> statement-breakpoint
CREATE FUNCTION public.attendance_property_similar(p_agency text, p_purpose text, p_id uuid, p_exclude uuid[])
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH principal AS (SELECT * FROM attendance_crm.catalog(p_agency,p_purpose) WHERE id=p_id),
  matches AS (
    SELECT p AS candidate, nullif(lower(trim(p.tipo)),'')=lower(trim(m.tipo)) AS same_type,
      nullif(lower(trim(p.cidade)),'')=lower(trim(m.cidade)) AND coalesce(p.uf,'')=coalesce(m.uf,'') AS same_city,
      nullif(lower(trim(p.bairro)),'')=lower(trim(m.bairro)) AS same_district,
      p.valor_modo='fixo' AND m.valor_modo='fixo' AND m.valor>0 AND p.valor BETWEEN m.valor*.8 AND m.valor*1.2 AS price_near,
      m.area_principal>0 AND attendance_crm.area_unit(p)=attendance_crm.area_unit(m)
        AND p.area_principal BETWEEN m.area_principal*.8 AND m.area_principal*1.2 AS area_near,
      m.dormitorios>0 AND p.dormitorios=m.dormitorios AS same_rooms
    FROM principal m JOIN attendance_crm.catalog(p_agency,p_purpose) p ON p.operacao=m.operacao AND p.id<>m.id
    WHERE NOT EXISTS (SELECT FROM unnest(p_exclude) excluded(id) WHERE excluded.id=p.id)
  ), ranked AS (
    SELECT candidate, array_remove(ARRAY[CASE WHEN same_city AND same_district THEN 'Mesmo bairro' END,
      CASE WHEN price_near THEN 'Mesma faixa de valor' END, CASE WHEN same_type THEN 'Mesmo tipo' END,
      CASE WHEN area_near THEN 'Área semelhante' END, CASE WHEN same_rooms THEN 'Mesma quantidade de quartos' END,
      CASE WHEN same_city AND NOT coalesce(same_district,false) THEN 'Mesma cidade' END],NULL) AS reasons,
      (CASE WHEN same_type THEN 3 ELSE 0 END + CASE WHEN same_city THEN 2 ELSE 0 END + CASE WHEN same_city AND same_district THEN 2 ELSE 0 END
       + CASE WHEN price_near THEN 3 ELSE 0 END + CASE WHEN area_near THEN 2 ELSE 0 END + CASE WHEN same_rooms THEN 1 ELSE 0 END) AS score
    FROM matches WHERE (same_type OR (same_city AND same_district)) AND (price_near OR area_near OR (same_type AND same_city AND same_district))
  ) SELECT attendance_crm.card(candidate,p_agency) || jsonb_build_object('reasons',reasons[1:2])
    FROM ranked WHERE score>=6 ORDER BY score DESC,(candidate).id LIMIT 5
$$;
CREATE OR REPLACE FUNCTION public.attendance_property_similar(p_agency text, p_purpose text, p_id uuid)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM public.attendance_property_similar(p_agency,p_purpose,p_id,ARRAY[]::uuid[])
$$;
--> statement-breakpoint
-- Readers use the function owner's RLS, including both restrictive policies on the link table.
CREATE FUNCTION public.attendance_linked_properties(p_attendance uuid)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('linkId', l.id, 'role', CASE WHEN l.position=0 THEN 'principal' ELSE 'secondary' END,
    'property', CASE WHEN p.id IS NOT NULL THEN attendance_crm.card(p,a.imobiliaria) END)
  FROM public.attendances a JOIN attendance_crm.property_links l ON l.attendance_id=a.id
  LEFT JOIN LATERAL attendance_crm.catalog(a.imobiliaria,a.finalidade) p ON p.id=l.property_id
  WHERE a.id=p_attendance AND attendance_crm.can_use()
  ORDER BY l.position
$$;
ALTER FUNCTION public.attendance_linked_properties(uuid) OWNER TO attendance_crm_link_writer;

-- The previous deployed app still expects only alternatives.
CREATE OR REPLACE FUNCTION public.attendance_property_links(p_attendance uuid)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT l - 'role' FROM public.attendance_linked_properties(p_attendance) l WHERE l->>'role'='secondary'
$$;

CREATE FUNCTION public.attendance_check_linked_properties(p_attendance uuid, p_agency text, p_purpose text, p_order jsonb)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('linkId', l.id, 'property', attendance_crm.card(p,p_agency))
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_order)='array' THEN
    CASE WHEN jsonb_array_length(p_order)<=6 THEN p_order ELSE '[]'::jsonb END ELSE '[]'::jsonb END)
    WITH ORDINALITY AS chosen(item,ord)
  LEFT JOIN attendance_crm.property_links l ON l.attendance_id=p_attendance AND l.id=(chosen.item->>'linkId')::uuid
  JOIN LATERAL attendance_crm.catalog(p_agency,p_purpose) p ON p.id=
    CASE WHEN chosen.item ? 'linkId' THEN l.property_id ELSE (chosen.item->>'propertyId')::uuid END
  ORDER BY chosen.ord
$$;
ALTER FUNCTION public.attendance_check_linked_properties(uuid,text,text,jsonb) OWNER TO attendance_crm_link_writer;
--> statement-breakpoint
-- The ordinary attendance writers (lead intake, imports) can keep writing a single primary.
-- Track it in the list without opening the link table to their database roles.
CREATE FUNCTION attendance_crm.sync_single_primary()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF new.imovel_id IS NULL AND nullif(btrim(new.imovel_ref),'') IS NULL THEN
    DELETE FROM attendance_crm.property_links WHERE attendance_id=new.id AND position=0;
  ELSE
    INSERT INTO attendance_crm.property_links(attendance_id,property_id,position)
    VALUES (new.id, (SELECT p.id FROM public.properties p WHERE p.id=new.imovel_id), 0)
    ON CONFLICT (attendance_id,position) DO UPDATE SET property_id=excluded.property_id;
  END IF;
  RETURN new;
END
$$;

CREATE TRIGGER attendance_sync_single_primary
AFTER INSERT OR UPDATE OF imovel_id,imovel_ref ON public.attendances
FOR EACH ROW WHEN (current_user <> 'attendance_crm_link_writer')
EXECUTE FUNCTION attendance_crm.sync_single_primary();

CREATE FUNCTION attendance_crm.trigger_has_links(p_id uuid, p_secondary_only boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pg_trigger_depth() > 0 AND EXISTS (
    SELECT FROM attendance_crm.property_links l WHERE l.attendance_id=p_id
      AND (NOT p_secondary_only OR l.position > 0)
  )
$$;

CREATE OR REPLACE FUNCTION attendance_crm.guard_context()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  prop public.properties_catalog;
BEGIN
  IF current_user = 'attendance_crm_link_writer' THEN RETURN new; END IF;
  IF tg_op = 'UPDATE' THEN
    IF ((new.imobiliaria,new.finalidade) IS DISTINCT FROM (old.imobiliaria,old.finalidade)
          AND attendance_crm.trigger_has_links(old.id,false)) OR
       ((new.imovel_id,new.imovel_ref) IS DISTINCT FROM (old.imovel_id,old.imovel_ref)
          AND attendance_crm.trigger_has_links(old.id,true)) THEN
      RAISE EXCEPTION 'Revise os imóveis vinculados antes de alterar o imóvel principal, a imobiliária ou a finalidade.';
    END IF;
    IF (new.imovel_id,new.imovel_ref) IS NOT DISTINCT FROM (old.imovel_id,old.imovel_ref) THEN RETURN new; END IF;
  END IF;
  IF current_user = 'authenticated' AND (new.imovel_id IS NOT NULL OR nullif(btrim(new.imovel_ref),'') IS NOT NULL) THEN
    SELECT * INTO prop FROM attendance_crm.catalog(new.imobiliaria,new.finalidade) p WHERE p.id=new.imovel_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Imóvel principal indisponível para este atendimento.'; END IF;
    new := jsonb_populate_record(new,attendance_crm.principal_fields(prop,new.imobiliaria));
  END IF;
  RETURN new;
END
$$;
DROP TRIGGER attendance_alternatives_context ON public.attendances;
CREATE TRIGGER attendance_alternatives_context
BEFORE INSERT OR UPDATE OF imovel_id,imovel_ref,imobiliaria,finalidade ON public.attendances
FOR EACH ROW EXECUTE FUNCTION attendance_crm.guard_context();
--> statement-breakpoint
CREATE FUNCTION public.attendance_save_with_linked_properties(
  p_id uuid, p_fields jsonb, p_expected uuid[], p_order jsonb, p_version timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a public.attendances;
  prior_main attendance_crm.property_links;
  link attendance_crm.property_links;
  prop public.properties_catalog;
  item jsonb;
  existing uuid[] := '{}';
  desired_links uuid[] := '{}';
  desired_properties uuid[] := '{}';
  agency text; purpose text; changed_context boolean;
  add_count int := 0;
  cols text; vals text;
  writable constant text[] := ARRAY['cliente_id','cliente_nome','telefone','email','contato_preferencial','origem','fonte_prospeccao','imobiliaria','finalidade','tipo_imovel','dormitorios','bairro_interesse','orcamento_min','orcamento_max','interesse_descricao','corretor_id','corretor_nome','prioridade','status','pipeline_stage','proximo_retorno','proximo_passo','observacoes','historico_inicial','motivo_perda','convertido_em_cliente','cliente_convertido_id'];
  primary_fields constant text[] := ARRAY['imovel_id','imovel_ref','imovel_codigo','imovel_descricao','imovel_endereco','imovel_bairro','imovel_cidade','imovel_tipo','imovel_valor'];
BEGIN
  IF attendance_crm.can_use() IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  IF jsonb_typeof(p_order) IS DISTINCT FROM 'array' OR p_expected IS NULL
     OR jsonb_typeof(p_fields) IS DISTINCT FROM 'object'
     OR EXISTS (SELECT FROM jsonb_object_keys(p_fields) k WHERE NOT(k=ANY(writable))) THEN
    RAISE EXCEPTION 'Seleção de imóveis ou dados do atendimento inválidos.';
  END IF;
  IF jsonb_array_length(p_order)>6 THEN RAISE EXCEPTION 'Vincule até cinco imóveis por atendimento.'; END IF;

  IF p_id IS NOT NULL THEN
    SELECT * INTO a FROM public.attendances WHERE id=p_id FOR UPDATE;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
    SELECT coalesce(array_agg(l.id ORDER BY l.position),'{}') INTO existing
      FROM attendance_crm.property_links l WHERE l.attendance_id=p_id;
    SELECT * INTO prior_main FROM attendance_crm.property_links l WHERE l.attendance_id=p_id AND l.position=0;
    IF a.updated_at IS DISTINCT FROM p_version OR existing IS DISTINCT FROM p_expected THEN
      RAISE EXCEPTION 'O atendimento mudou. Reabra a edição para revisar os imóveis vinculados.';
    END IF;
  ELSIF p_expected <> '{}' OR p_version IS NOT NULL THEN
    RAISE EXCEPTION 'Seleção inicial de imóveis inválida.';
  END IF;

  agency := coalesce(p_fields->>'imobiliaria', a.imobiliaria, 'cordial');
  purpose := coalesce(p_fields->>'finalidade', a.finalidade, 'compra');
  changed_context := p_id IS NOT NULL AND (agency,purpose) IS DISTINCT FROM (a.imobiliaria,a.finalidade);

  FOR item IN SELECT elem FROM jsonb_array_elements(p_order) WITH ORDINALITY AS selected(elem,ord) ORDER BY ord LOOP
    IF jsonb_typeof(item)<>'object' THEN RAISE EXCEPTION 'Vínculo de imóvel inválido.'; END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(item))<>1 THEN RAISE EXCEPTION 'Vínculo de imóvel inválido.'; END IF;

    IF jsonb_typeof(item->'linkId')='string' THEN
      SELECT * INTO link FROM attendance_crm.property_links l WHERE l.attendance_id=p_id AND l.id=(item->>'linkId')::uuid;
      IF NOT FOUND THEN RAISE EXCEPTION 'Vínculo de imóvel inválido.'; END IF;
    ELSIF jsonb_typeof(item->'propertyId')='string' THEN
      SELECT * INTO link FROM attendance_crm.property_links l WHERE l.attendance_id=p_id AND l.property_id=(item->>'propertyId')::uuid;
      IF NOT FOUND THEN
        add_count := add_count + 1;
        link.id := gen_random_uuid();
        link.property_id := (item->>'propertyId')::uuid;
        link.attendance_id := NULL;
      END IF;
    ELSE
      RAISE EXCEPTION 'Vínculo de imóvel inválido.';
    END IF;

    IF link.id=ANY(desired_links) OR link.property_id=ANY(desired_properties) THEN
      RAISE EXCEPTION 'O mesmo imóvel não pode ser vinculado duas vezes.';
    END IF;

    IF changed_context OR link.attendance_id IS NULL OR
       (cardinality(desired_links)=0 AND link.id IS DISTINCT FROM prior_main.id) THEN
      SELECT * INTO prop FROM attendance_crm.catalog(agency,purpose) p WHERE p.id=link.property_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Revise os imóveis indisponíveis ou incompatíveis com a imobiliária e a finalidade.'; END IF;
      IF cardinality(desired_links)=0 THEN
        p_fields := p_fields || attendance_crm.principal_fields(prop,agency);
      END IF;
    END IF;
    desired_links := array_append(desired_links,link.id);
    desired_properties := array_append(desired_properties,link.property_id);
  END LOOP;

  IF cardinality(desired_links)>5 AND (cardinality(existing)<6 OR add_count>0) THEN
    RAISE EXCEPTION 'Vincule até cinco imóveis por atendimento. Remova um vínculo para liberar uma vaga.';
  END IF;
  IF cardinality(desired_links)=0 AND prior_main.id IS NOT NULL THEN
    p_fields := p_fields || (SELECT jsonb_object_agg(k,NULL::jsonb) FROM unnest(primary_fields) k);
  END IF;

  SELECT string_agg(format('%I',k),',' ORDER BY k),string_agg(format('f.%I',k),',' ORDER BY k)
    INTO cols,vals FROM jsonb_object_keys(p_fields) k;
  IF p_id IS NULL THEN
    IF cols IS NULL THEN RAISE EXCEPTION 'Informe os dados do atendimento.'; END IF;
    EXECUTE format('INSERT INTO public.attendances(created_by,%s) SELECT auth.uid(),%s FROM jsonb_populate_record(NULL::public.attendances,$1) f RETURNING *',cols,vals)
      INTO STRICT a USING p_fields;
  ELSIF cols IS NOT NULL THEN
    EXECUTE format('UPDATE public.attendances SET (%s)=(SELECT %s FROM jsonb_populate_record(NULL::public.attendances,$1) f) WHERE id=$2 RETURNING *',cols,vals)
      INTO STRICT a USING p_fields,p_id;
  ELSIF existing IS DISTINCT FROM desired_links THEN
    UPDATE public.attendances SET updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO STRICT a;
  END IF;

  IF existing IS DISTINCT FROM desired_links THEN
    DELETE FROM attendance_crm.property_links WHERE attendance_id=a.id;
    INSERT INTO attendance_crm.property_links(id,attendance_id,property_id,position)
      SELECT chosen.id,a.id,chosen.property_id,(chosen.ord-1)::smallint
      FROM unnest(desired_links,desired_properties) WITH ORDINALITY chosen(id,property_id,ord);
  END IF;
  RETURN (SELECT jsonb_object_agg(k,v) FROM jsonb_each(to_jsonb(a)) AS result(k,v)
    WHERE k=ANY(writable || primary_fields || ARRAY['id','created_by','created_at','updated_at']));
END
$$;
ALTER FUNCTION public.attendance_save_with_linked_properties(uuid,jsonb,uuid[],jsonb,timestamptz) OWNER TO attendance_crm_link_writer;
--> statement-breakpoint
-- Compatibility with the previously deployed form during the database-first rollout.
CREATE OR REPLACE FUNCTION public.attendance_save_with_properties(
  p_id uuid, p_fields jsonb, p_expected uuid[], p_keep uuid[], p_add uuid[], p_version timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_links uuid[]; secondary_links uuid[]; primary_link uuid;
  requested jsonb := '[]'::jsonb; retained jsonb;
BEGIN
  IF attendance_crm.can_use() IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  IF p_expected IS NULL OR p_keep IS NULL OR p_add IS NULL OR NOT p_keep <@ p_expected OR
     cardinality(p_keep)>5 OR cardinality(p_add)>5 OR
     (SELECT count(DISTINCT k) FROM unnest(p_keep) k)<>cardinality(p_keep) THEN
    RAISE EXCEPTION 'Seleção de imóveis inválida.';
  END IF;
  SELECT coalesce(array_agg(id ORDER BY position),'{}'),
    coalesce(array_agg(id) FILTER (WHERE position>0),'{}'),
    (array_agg(id) FILTER (WHERE position=0))[1]
  INTO current_links,secondary_links,primary_link
  FROM attendance_crm.property_links WHERE attendance_id=p_id;
  IF cardinality(secondary_links)<>cardinality(p_expected) OR NOT secondary_links @> p_expected THEN
    RAISE EXCEPTION 'O atendimento mudou. Reabra a edição para revisar os imóveis vinculados.';
  END IF;
  IF NOT (p_fields ? 'imovel_id' OR p_fields ? 'imovel_ref') OR
     (p_fields->>'imovel_id' IS NOT NULL AND EXISTS (
       SELECT FROM attendance_crm.property_links WHERE id=primary_link AND property_id::text=p_fields->>'imovel_id'
     )) THEN
    IF primary_link IS NOT NULL THEN requested := jsonb_build_array(jsonb_build_object('linkId',primary_link)); END IF;
  ELSIF p_fields->>'imovel_id' IS NOT NULL THEN
    requested := jsonb_build_array(jsonb_build_object('propertyId',p_fields->>'imovel_id'));
  ELSIF nullif(p_fields->>'imovel_ref','') IS NOT NULL THEN
    RAISE EXCEPTION 'Escolha o imóvel pelo catálogo.';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('linkId',id) ORDER BY position),'[]'::jsonb)
   INTO retained FROM attendance_crm.property_links WHERE attendance_id=p_id AND id=ANY(p_keep);
  requested := requested || retained ||
    (SELECT coalesce(jsonb_agg(jsonb_build_object('propertyId',id) ORDER BY ord),'[]'::jsonb)
      FROM unnest(p_add) WITH ORDINALITY AS added(id,ord));
  RETURN public.attendance_save_with_linked_properties(p_id,
    p_fields - ARRAY['created_by','imovel_id','imovel_ref','imovel_codigo','imovel_descricao','imovel_endereco','imovel_bairro','imovel_cidade','imovel_tipo','imovel_valor'],
    current_links,requested,p_version);
END
$$;
ALTER FUNCTION public.attendance_save_with_properties(uuid,jsonb,uuid[],uuid[],uuid[],timestamptz) OWNER TO attendance_crm_link_writer;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM attendance_crm_link_writer;
REVOKE ALL ON FUNCTION attendance_crm.scoped_text(public.properties_catalog,text), attendance_crm.title(public.properties_catalog),
  attendance_crm.visible_codes(public.properties_catalog), attendance_crm.display_code(public.properties_catalog,text),
  attendance_crm.principal_fields(public.properties_catalog,text),
  attendance_crm.search_page(text,text,text,uuid,int,int), attendance_crm.sync_single_primary(),attendance_crm.trigger_has_links(uuid,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION attendance_crm.scoped_text(public.properties_catalog,text), attendance_crm.title(public.properties_catalog),
  attendance_crm.visible_codes(public.properties_catalog), attendance_crm.display_code(public.properties_catalog,text),
  attendance_crm.principal_fields(public.properties_catalog,text),
  attendance_crm.search_page(text,text,text,uuid,int,int),attendance_crm.trigger_has_links(uuid,boolean)
  TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.attendance_property_search_page(text,text,text,int),
  public.attendance_property_similar(text,text,uuid,uuid[]), public.attendance_linked_properties(uuid),
  public.attendance_check_linked_properties(uuid,text,text,jsonb),
  public.attendance_save_with_linked_properties(uuid,jsonb,uuid[],jsonb,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attendance_property_search_page(text,text,text,int),
  public.attendance_property_similar(text,text,uuid,uuid[]), public.attendance_linked_properties(uuid),
  public.attendance_check_linked_properties(uuid,text,text,jsonb),
  public.attendance_save_with_linked_properties(uuid,jsonb,uuid[],jsonb,timestamptz) TO authenticated;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
