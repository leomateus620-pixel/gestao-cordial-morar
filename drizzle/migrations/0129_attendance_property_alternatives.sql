-- Internal links belong to the attendance. A deleted property leaves its link as history.
CREATE SCHEMA attendance_crm;
--> statement-breakpoint
REVOKE ALL ON SCHEMA attendance_crm FROM PUBLIC, anon;
--> statement-breakpoint
GRANT USAGE ON SCHEMA attendance_crm TO authenticated;
--> statement-breakpoint
CREATE FUNCTION attendance_crm.can_use() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT NOT public.is_meta_reviewer() AND NOT public.is_atendimentos_viewer() AND (
    public.has_role(auth.uid(),'admin') OR (NOT public.has_role(auth.uid(),'financeiro') AND
      (public.has_role(auth.uid(),'corretor') OR public.has_role(auth.uid(),'secretaria'))))
$$;
--> statement-breakpoint
CREATE TABLE attendance_crm.alternatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id uuid NOT NULL REFERENCES public.attendances(id) ON DELETE CASCADE,
  property_id uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
  UNIQUE (attendance_id, property_id), UNIQUE (attendance_id, position)
);
--> statement-breakpoint
ALTER TABLE attendance_crm.alternatives ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY parent_access ON attendance_crm.alternatives TO authenticated
  USING (attendance_crm.can_use() AND EXISTS (SELECT 1 FROM public.attendances a WHERE a.id = attendance_id));
--> statement-breakpoint
CREATE POLICY meta_reviewer_block ON attendance_crm.alternatives AS RESTRICTIVE TO authenticated
  USING (NOT public.is_meta_reviewer());
--> statement-breakpoint
CREATE POLICY atendimentos_viewer_block ON attendance_crm.alternatives AS RESTRICTIVE TO authenticated
  USING (NOT public.is_atendimentos_viewer());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON attendance_crm.alternatives TO authenticated;
--> statement-breakpoint
-- Use the same invoker catalog as Imóveis. For 'ambas' each concrete brand must be authorized.
CREATE FUNCTION attendance_crm.catalog(p_agency text, p_purpose text)
RETURNS SETOF public.properties_catalog LANGUAGE sql STABLE SECURITY INVOKER AS $$
  SELECT p.* FROM public.properties_catalog p
  WHERE attendance_crm.can_use()
    AND p.situacao_rank = 0 AND NOT coalesce(p.is_draft, false)
    AND coalesce(p.removal_state, '') <> 'pending_removal'
    AND ((p.operacao = 'venda' AND p_purpose IN ('compra','ambos')) OR (p.operacao = 'aluguel' AND p_purpose IN ('aluguel','ambos')))
    AND EXISTS (SELECT 1 FROM unnest(ARRAY['cordial','morar']) b
      WHERE (p_agency = b OR p_agency = 'ambas') AND b = ANY(p.providers)
        AND public.current_user_has_notification_agency_access(b))
$$;
--> statement-breakpoint
CREATE FUNCTION attendance_crm.area_unit(p public.properties_catalog) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(nullif(lower(trim(CASE lower(p.area_tipo)
    WHEN 'terreno' THEN p.area_terreno_unidade WHEN 'total' THEN p.area_total_unidade
    WHEN 'privativa' THEN p.area_privativa_unidade WHEN 'construida' THEN p.area_construida_unidade
    WHEN 'construído' THEN p.area_construida_unidade END)), ''), 'm²')
$$;
--> statement-breakpoint
CREATE FUNCTION attendance_crm.code(p public.properties_catalog, p_agency text) RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(
    CASE WHEN p_agency IN ('cordial','ambas') AND 'cordial' = ANY(p.providers) AND public.current_user_has_notification_agency_access('cordial') THEN p.codigo_cordial END,
    CASE WHEN p_agency IN ('morar','ambas') AND 'morar' = ANY(p.providers) AND public.current_user_has_notification_agency_access('morar') THEN p.codigo_morar END, p.codigo)
$$;
--> statement-breakpoint
CREATE FUNCTION attendance_crm.card(p public.properties_catalog, p_agency text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object('id', p.id, 'code', attendance_crm.code(p,p_agency),
    'type', p.tipo, 'title', coalesce(nullif(p.nome_empreendimento,''), nullif(p.seo_titulo,''), nullif(p.tipo,''), 'Imóvel'),
    'operation', p.operacao, 'price', CASE WHEN p.valor_modo = 'fixo' AND p.valor > 0 THEN p.valor END,
    'district', p.bairro, 'city', p.cidade, 'area', nullif(p.area_principal,0), 'unit', attendance_crm.area_unit(p),
    'rooms', p.dormitorios, 'parking', p.vagas, 'coverPath', (SELECT coalesce(i.processed_storage_path, i.storage_path)
      FROM public.property_images i WHERE i.property_id = p.id AND NOT coalesce(i.pending_remote_delete,false)
      ORDER BY i.position, i.id LIMIT 1))
$$;
--> statement-breakpoint
CREATE FUNCTION public.attendance_property_search(p_agency text, p_purpose text, p_term text DEFAULT '', p_id uuid DEFAULT NULL)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT attendance_crm.card(p,p_agency) FROM attendance_crm.catalog(p_agency,p_purpose) p
  WHERE (p_id IS NULL OR p.id=p_id) AND (coalesce(p_term,'')='' OR
    strpos(lower(concat_ws(' ',attendance_crm.code(p,p_agency),p.tipo,p.nome_empreendimento,p.seo_titulo,p.localizacao_exibida,p.bairro,p.cidade)), lower(left(trim(p_term),120)))>0)
  ORDER BY (p_term = attendance_crm.code(p,p_agency)) DESC NULLS LAST, p.created_at DESC, p.id LIMIT 24
$$;
--> statement-breakpoint
CREATE FUNCTION public.attendance_property_similar(p_agency text, p_purpose text, p_id uuid)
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
--> statement-breakpoint
CREATE FUNCTION public.attendance_property_links(p_attendance uuid) RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object('linkId', l.id, 'property', CASE WHEN p.id IS NOT NULL THEN attendance_crm.card(p,a.imobiliaria) END)
  FROM public.attendances a JOIN attendance_crm.alternatives l ON l.attendance_id=a.id
  LEFT JOIN LATERAL attendance_crm.catalog(a.imobiliaria,a.finalidade) p ON p.id=l.property_id
  WHERE a.id=p_attendance ORDER BY l.position
$$;
--> statement-breakpoint
-- Other callers can keep editing the attendance. A change of search context needs an explicit selection reset.
CREATE FUNCTION attendance_crm.guard_context() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF (NEW.imovel_id,NEW.imobiliaria,NEW.finalidade) IS DISTINCT FROM (OLD.imovel_id,OLD.imobiliaria,OLD.finalidade)
     AND EXISTS (SELECT FROM attendance_crm.alternatives WHERE attendance_id=OLD.id) THEN
    RAISE EXCEPTION 'Confirme a troca do imóvel e das alternativas no atendimento.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER attendance_alternatives_context BEFORE UPDATE OF imovel_id,imobiliaria,finalidade ON public.attendances
FOR EACH ROW EXECUTE FUNCTION attendance_crm.guard_context();
--> statement-breakpoint
-- One transaction, including the normal attendance triggers. Only fields supplied by the caller are assigned,
-- preserving defaults on insert and column-specific assignment/notification triggers on update.
CREATE FUNCTION public.attendance_save_with_properties(p_id uuid, p_fields jsonb, p_expected uuid[], p_keep uuid[], p_add uuid[], p_version timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  cols text; vals text; rec public.attendances; previous_primary uuid; existing uuid[]; op text; n int;
  writable constant text[] := ARRAY['cliente_id','cliente_nome','telefone','email','contato_preferencial','origem','fonte_prospeccao','imobiliaria','finalidade','tipo_imovel','dormitorios','bairro_interesse','orcamento_min','orcamento_max','imovel_id','imovel_ref','imovel_codigo','imovel_descricao','imovel_endereco','imovel_bairro','imovel_cidade','imovel_tipo','imovel_valor','interesse_descricao','corretor_id','corretor_nome','prioridade','status','pipeline_stage','proximo_retorno','proximo_passo','observacoes','historico_inicial','motivo_perda','convertido_em_cliente','cliente_convertido_id'];
BEGIN
  IF NOT attendance_crm.can_use() THEN RAISE insufficient_privilege; END IF;
  IF p_keep IS NULL OR p_add IS NULL OR p_expected IS NULL OR cardinality(p_keep)+cardinality(p_add)>5 OR cardinality(p_expected)>5
    OR NOT (p_keep <@ p_expected) OR (SELECT count(DISTINCT k) FROM unnest(p_keep) k)<>cardinality(p_keep)
    OR (SELECT count(DISTINCT k) FROM unnest(p_add) k)<>cardinality(p_add) THEN RAISE EXCEPTION 'Seleção de alternativas inválida.'; END IF;
  IF p_id IS NULL THEN
    IF cardinality(p_expected)>0 THEN RAISE EXCEPTION 'Seleção inicial inválida.'; END IF;
    p_fields := p_fields - 'created_by';
  ELSE
    SELECT * INTO STRICT rec FROM public.attendances WHERE id=p_id FOR UPDATE;
    previous_primary := rec.imovel_id;
    SELECT coalesce(array_agg(id ORDER BY id),'{}') INTO existing FROM attendance_crm.alternatives WHERE attendance_id=p_id;
    IF p_version IS DISTINCT FROM rec.updated_at OR NOT (p_expected @> existing AND existing @> p_expected) THEN
      RAISE EXCEPTION 'O atendimento mudou. Reabra a edição para revisar as alternativas.';
    END IF;
    DELETE FROM attendance_crm.alternatives WHERE attendance_id=p_id AND NOT (id=ANY(p_keep));
  END IF;
  IF jsonb_typeof(p_fields) IS DISTINCT FROM 'object' OR p_fields='{}' OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_fields) k WHERE NOT(k=ANY(writable))) THEN RAISE EXCEPTION 'Campos de atendimento inválidos.'; END IF;
  SELECT string_agg(format('%I',k),',' ORDER BY k),string_agg(format('f.%I',k),',' ORDER BY k) INTO cols,vals FROM jsonb_object_keys(p_fields) k;
  IF p_id IS NULL THEN
    EXECUTE format('INSERT INTO public.attendances(created_by,%s) SELECT auth.uid(),%s FROM jsonb_populate_record(NULL::public.attendances,$1) f RETURNING *',cols,vals) INTO STRICT rec USING p_fields;
  ELSE
    EXECUTE format('UPDATE public.attendances SET (%s)=(SELECT %s FROM jsonb_populate_record(NULL::public.attendances,$1) f) WHERE id=$2 RETURNING *',cols,vals) INTO STRICT rec USING p_fields,p_id;
  END IF;
  IF cardinality(p_add)>0 OR (rec.imovel_id IS NOT NULL AND rec.imovel_id IS DISTINCT FROM previous_primary) THEN
    SELECT operacao INTO op FROM attendance_crm.catalog(rec.imobiliaria,rec.finalidade) WHERE id=rec.imovel_id;
    IF op IS NULL THEN RAISE EXCEPTION 'Imóvel principal indisponível para este atendimento.'; END IF;
  END IF;
  IF cardinality(p_add)>0 THEN
    SELECT count(*) INTO n FROM attendance_crm.catalog(rec.imobiliaria,rec.finalidade) WHERE id=ANY(p_add) AND id<>rec.imovel_id AND operacao=op;
    IF n<>cardinality(p_add) THEN RAISE EXCEPTION 'Uma das opções mudou ou ficou indisponível. Revise a seleção.'; END IF;
    WITH free AS (SELECT pos,row_number() OVER (ORDER BY pos) AS ord FROM generate_series(1,5) pos
      WHERE NOT EXISTS (SELECT FROM attendance_crm.alternatives l WHERE l.attendance_id=rec.id AND l.position=pos))
    INSERT INTO attendance_crm.alternatives(attendance_id,property_id,position)
      SELECT rec.id,added.id,free.pos FROM unnest(p_add) WITH ORDINALITY added(id,ord) JOIN free USING(ord);
  END IF;
  -- New private columns on attendances never become part of the response.
  RETURN (SELECT jsonb_object_agg(k,v) FROM jsonb_each(to_jsonb(rec)) AS item(k,v)
    WHERE k=ANY(writable || ARRAY['id','created_by','created_at','updated_at']));

END $$;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA attendance_crm FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA attendance_crm TO authenticated, service_role;
--> statement-breakpoint
GRANT USAGE ON SCHEMA attendance_crm TO service_role;
--> statement-breakpoint
GRANT SELECT ON attendance_crm.alternatives TO service_role;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.attendance_property_search(text,text,text,uuid), public.attendance_property_similar(text,text,uuid), public.attendance_property_links(uuid), public.attendance_save_with_properties(uuid,jsonb,uuid[],uuid[],uuid[],timestamptz) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.attendance_property_search(text,text,text,uuid), public.attendance_property_similar(text,text,uuid), public.attendance_property_links(uuid), public.attendance_save_with_properties(uuid,jsonb,uuid[],uuid[],uuid[],timestamptz) TO authenticated;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
