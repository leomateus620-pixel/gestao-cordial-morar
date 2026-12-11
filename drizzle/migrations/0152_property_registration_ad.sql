-- The property remains the draft's identity. Working prose and approvals are private.
CREATE TABLE public.property_registration_ads (
  property_id uuid PRIMARY KEY REFERENCES public.properties(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 0,
  draft jsonb,
  draft_property_revision integer,
  approval jsonb,
  approved_revision integer,
  approved_content jsonb,
  approved_imobi jsonb
);
ALTER TABLE public.property_registration_ads ENABLE ROW LEVEL SECURITY;
CREATE POLICY meta_reviewer_block ON public.property_registration_ads AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.property_registration_ads AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
REVOKE ALL ON public.property_registration_ads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.property_registration_ads TO service_role;

-- A single marker controls the public projection. Existing texts retain their rendering.
ALTER TABLE public.properties ADD COLUMN registration_ad boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.property_ad_description(p public.properties, _brand text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _brand
    WHEN 'cordial' THEN public.cordial_site_strip_hidden_address(p, copy)
    WHEN 'morar' THEN public.morar_site_strip_hidden_address(p, copy)
  END
  FROM (SELECT CASE WHEN p.registration_ad THEN replace(p.descricao_imovel,
    E'\n\nAgende uma visita com a nossa equipe.\n\n',
    CASE _brand
      WHEN 'cordial' THEN E'\n\nEntre em contato com a Cordial Imóveis e agende sua visita.\n\n'
      WHEN 'morar' THEN E'\n\nEntre em contato com a Morar Imóveis e agende sua visita.\n\n'
    END) ELSE p.descricao_imovel END AS copy) prose
$$;
REVOKE ALL ON FUNCTION public.property_ad_description(public.properties, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.property_ad_description(public.properties, text) TO service_role, public_bot_owner;

DO $$
DECLARE brand text; definition text; updated text;
BEGIN
  FOREACH brand IN ARRAY ARRAY['cordial', 'morar'] LOOP
    definition := pg_get_viewdef(format('public.%s_site_eligible', brand)::regclass, false);
    updated := regexp_replace(definition,
      '(?:public\.)?' || brand || '_site_strip_hidden_address\(p\.\*,\s*p\.descricao_imovel\)',
      format('public.property_ad_description(p.*, %L)', brand));
    IF updated = definition THEN RAISE EXCEPTION '%_site_eligible: expressão da descrição não encontrada', brand; END IF;
    EXECUTE format('CREATE OR REPLACE VIEW public.%s_site_eligible WITH (security_invoker=true) AS %s', brand, rtrim(updated, '; '));
  END LOOP;
END $$;

-- The wizard uses the same rendering and street policy as the eligible views.
CREATE FUNCTION public.property_registration_ad_preview(_input jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  WITH sanitized AS (
    SELECT _input || jsonb_build_object('registration_ad', true, 'descricao_imovel',
      coalesce(public.morar_site_strip_hidden_address(p, p.descricao_imovel), '')) AS copy
    FROM jsonb_populate_record(NULL::public.properties, _input) p
  )
  SELECT jsonb_build_object(
    'canonical', p.descricao_imovel,
    'cordial', jsonb_build_object('description', public.property_ad_description(p, 'cordial'),
      'highlights', public.cordial_site_strip_hidden_address(p, p.pontos_fortes)),
    'morar', jsonb_build_object('description', public.property_ad_description(p, 'morar'),
      'highlights', public.morar_site_strip_hidden_address(p, p.pontos_fortes))
  )
  FROM sanitized CROSS JOIN LATERAL jsonb_populate_record(NULL::public.properties, sanitized.copy) p
$$;

-- Pin the public content even if a caller updates a property without a revision.
CREATE FUNCTION public.property_registration_ad_content(p public.properties)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_object_agg(key, value) FROM jsonb_each(to_jsonb(p))
  WHERE key IN ('carteira','operacao','tipo','finalidade','bairro','cidade','uf',
    'localizacao_exibida','logradouro','numero','complemento','cep','exibir_endereco_site',
    'dormitorios','suites','banheiros','vagas','salas','area_principal','area_tipo','area_total',
    'area_util','area_construida','area_terreno','mobiliado','aceita_financiamento','permuta',
    'valor','valor_modo','valor_iptu','valor_condominio','pontos_fortes','descricao_imovel',
    'exibir_imovel','disponibilidade','publish_targets','registration_ad')
$$;

CREATE FUNCTION public.property_registration_ad_can_edit(p public.properties, _actor uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p.source = 'gestao_cordial' AND p.registration_completed_at IS NULL
    AND p.archived_at IS NULL AND p.removal_state IS NULL
    AND NOT public.has_role(_actor, 'meta_reviewer')
    AND NOT public.has_role(_actor, 'atendimentos_viewer')
    AND (public.has_role(_actor, 'admin') OR public.has_role(_actor, 'secretaria')
      OR (public.has_role(_actor, 'corretor') AND _actor IN (p.created_by, p.corretor_id)))
$$;

CREATE FUNCTION public.property_registration_ad_save(
  _property_id uuid, _actor uuid, _expected_revision integer, _version integer,
  _draft jsonb, _approval jsonb, _payload jsonb, _imobi jsonb
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  p public.properties;
  a public.property_registration_ads;
  receipt jsonb;
  columns text;
  previous_targets jsonb;
  dropped jsonb;
  same_copy boolean;
BEGIN
  SELECT * INTO p FROM public.properties WHERE id = _property_id FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(public.property_registration_ad_can_edit(p, _actor), false) THEN
    RAISE EXCEPTION 'Cadastro já concluído ou sem permissão para revisar.';
  END IF;
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = p.id FOR UPDATE;
  IF coalesce(a.version, 0) <> _version OR p.revision IS DISTINCT FROM _expected_revision THEN
    RAISE EXCEPTION 'O cadastro mudou em outra tela. Reabra para revisar a versão salva.' USING ERRCODE = '40001';
  END IF;

  -- Saving a working draft writes only the private review. No properties update or sync.
  IF _approval IS NULL THEN
    INSERT INTO public.property_registration_ads(property_id, version, draft, draft_property_revision)
    VALUES (p.id, 1, _draft, p.revision)
    ON CONFLICT (property_id) DO UPDATE
      SET draft = excluded.draft, draft_property_revision = p.revision,
          version = property_registration_ads.version + 1;
  ELSE
    same_copy := a.approval->>'key' = _approval->>'key'
      AND a.approved_content = public.property_registration_ad_content(p);
    IF NOT coalesce(same_copy, false) OR NOT (to_jsonb(p) @> _payload) THEN
      -- _payload is built from Gestão's write allowlist, server-side. Own intents
      -- can already exist after a partial request. Do not invoke edit-and-enqueue.
      SELECT string_agg(quote_ident(key), ', ') INTO columns
      FROM jsonb_object_keys(_payload) AS k(key)
      WHERE key NOT IN ('id','revision','created_by','is_draft','registration_completed_at',
        'source','source_property_id','archived_at','removal_state');
      EXECUTE format('UPDATE public.properties SET (%1$s, revision, last_user_edit_at, updated_at) =
        (SELECT %1$s, $3, now(), now() FROM jsonb_populate_record(NULL::public.properties, $1))
        WHERE id = $2 RETURNING *', columns)
      INTO p USING _payload, p.id, p.revision + 1;
    END IF;
    IF same_copy THEN
      receipt := a.approval;
    ELSE
      previous_targets := CASE WHEN a.approval->>'integration' = _approval->>'integration' THEN
        coalesce(a.approval->'pendingWithdrawals','[]'::jsonb) ||
        coalesce((SELECT jsonb_agg(s->'brand') FROM jsonb_array_elements(a.approval->'sends') s
          WHERE (s->>'accepted')::boolean), '[]'::jsonb) ELSE '[]'::jsonb END;
      SELECT coalesce(jsonb_agg(DISTINCT t), '[]'::jsonb) INTO dropped
        FROM jsonb_array_elements_text(previous_targets) t WHERE NOT (_approval->'targets' ? t);
      receipt := _approval || jsonb_build_object('id',gen_random_uuid(),'at',now(),'by',_actor,
        'sends','[]'::jsonb,'pendingWithdrawals',dropped);
    END IF;
    INSERT INTO public.property_registration_ads(property_id, version, draft, draft_property_revision,
        approval, approved_revision, approved_content, approved_imobi)
      VALUES(p.id, 1, _draft, p.revision, receipt, p.revision,
        public.property_registration_ad_content(p), _imobi)
      ON CONFLICT (property_id) DO UPDATE SET
        draft = excluded.draft, draft_property_revision = p.revision,
        approval = excluded.approval, approved_revision = p.revision,
        approved_content = excluded.approved_content, approved_imobi = excluded.approved_imobi,
        version = property_registration_ads.version + 1;
  END IF;
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = p.id;
  RETURN jsonb_build_object('version',a.version,'propertyRevision',p.revision,'approval',a.approval);
END $$;

CREATE FUNCTION public.property_registration_ad_current(
  p public.properties, a public.property_registration_ads, _actor uuid, _version integer, _approval_id uuid
)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(public.property_registration_ad_can_edit(p, _actor)
    AND a.version = _version AND (a.approval->>'id')::uuid = _approval_id
    AND p.revision = a.approved_revision AND public.property_registration_ad_content(p) = a.approved_content, false)
$$;

-- Send receipts are committed with the existing channel intents. Retrying a
-- lost response or a partial send therefore skips every accepted destination.
CREATE FUNCTION public.property_registration_ad_request(
  _property_id uuid, _actor uuid, _version integer, _approval_id uuid,
  _external_reference text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  p public.properties;
  a public.property_registration_ads;
  brand text;
  response jsonb;
  pending text[];
  to_withdraw text[];
  remaining jsonb := '[]';
  sends jsonb := '[]';
  accepted boolean;
BEGIN
  SELECT * INTO p FROM public.properties WHERE id = _property_id FOR UPDATE;
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = p.id FOR UPDATE;
  IF NOT public.property_registration_ad_current(p, a, _actor, _version, _approval_id) THEN
    RAISE EXCEPTION 'A aprovação ficou desatualizada. Revise o anúncio novamente.' USING ERRCODE = '40001';
  END IF;
  SELECT coalesce(array_agg(t), '{}'::text[]) INTO pending
    FROM jsonb_array_elements_text(a.approval->'targets') t
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a.approval->'sends') s
      WHERE s->>'brand' = t AND (s->>'accepted')::boolean);
  SELECT coalesce(array_agg(t), '{}'::text[]) INTO to_withdraw
    FROM jsonb_array_elements_text(a.approval->'pendingWithdrawals') t;

  IF a.approval->>'integration' = 'imobi' THEN
    IF _external_reference IS NULL THEN RAISE EXCEPTION 'Integração mudou. Refaça a revisão.'; END IF;
    IF EXISTS (
      SELECT 1 FROM unnest(pending || to_withdraw) AS t
      WHERE NOT public.has_role(_actor, 'admin')
        AND NOT EXISTS (SELECT 1 FROM public.user_agencies u WHERE u.user_id = _actor AND u.agency::text IN (t, 'ambas'))
    ) THEN RAISE EXCEPTION 'Sem permissão para um dos destinos ImobiBrasil.'; END IF;
    IF cardinality(to_withdraw) > 0 THEN
      response := public.property_publication_request(p.id,to_withdraw,'unpublish',_actor,_external_reference,p.revision);
      IF NOT coalesce((response->>'ok')::boolean,false) THEN RAISE EXCEPTION 'Retirada pendente na ImobiBrasil.'; END IF;
      SELECT * INTO p FROM public.properties WHERE id = _property_id;
    END IF;
    IF cardinality(pending) > 0 THEN
      response := public.property_publication_request(p.id,pending,'publish',_actor,_external_reference,p.revision);
      IF NOT coalesce((response->>'ok')::boolean,false) THEN RAISE EXCEPTION 'Envio não aceito pela fila ImobiBrasil.'; END IF;
      SELECT * INTO p FROM public.properties WHERE id = _property_id;
    END IF;
    FOREACH brand IN ARRAY pending LOOP
      sends := sends || jsonb_build_array(jsonb_build_object('brand',brand,'accepted',true));
    END LOOP;
  ELSE
    IF _external_reference IS NOT NULL THEN RAISE EXCEPTION 'Integração mudou. Refaça a revisão.'; END IF;
    FOREACH brand IN ARRAY to_withdraw LOOP
      BEGIN
        response := CASE brand
          WHEN 'cordial' THEN public.cordial_site_request_publication(p.id,_actor,false,p.revision)
          WHEN 'morar' THEN public.morar_site_request_publication(p.id,_actor,false,p.revision,true,false)
        END;
        IF NOT coalesce((response->>'ok')::boolean,false) THEN remaining := remaining || to_jsonb(brand); END IF;
      EXCEPTION WHEN OTHERS THEN
        remaining := remaining || to_jsonb(brand);
      END;
    END LOOP;
    FOREACH brand IN ARRAY pending LOOP
      BEGIN
        response := CASE brand
          WHEN 'cordial' THEN public.cordial_site_request_publication(p.id,_actor,true,p.revision)
          WHEN 'morar' THEN public.morar_site_request_publication(p.id,_actor,true,p.revision,true,false)
        END;
        accepted := coalesce((response->>'ok')::boolean,false);
        sends := sends || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
          'brand',brand,'accepted',accepted,'siteState',response->>'state',
          'message',CASE WHEN accepted THEN response->>'blockReason' ELSE 'O canal não aceitou a solicitação.' END)));
      EXCEPTION WHEN OTHERS THEN
        sends := sends || jsonb_build_array(jsonb_build_object('brand',brand,'accepted',false,'message',SQLERRM));
      END;
    END LOOP;
  END IF;

  SELECT coalesce(jsonb_agg(s ORDER BY s->>'brand'), '[]'::jsonb) INTO sends
  FROM jsonb_array_elements(sends || (SELECT coalesce(jsonb_agg(x), '[]'::jsonb)
    FROM jsonb_array_elements(a.approval->'sends') x WHERE (x->>'accepted')::boolean)) s;
  UPDATE public.property_registration_ads SET approved_revision = p.revision,
    draft_property_revision = p.revision, approved_content = public.property_registration_ad_content(p),
    approval = a.approval || jsonb_build_object('sends',sends,'pendingWithdrawals',remaining)
    WHERE property_id = p.id RETURNING * INTO a;
  RETURN jsonb_build_object('version',a.version,'propertyRevision',p.revision,'approval',a.approval);
END $$;

CREATE FUNCTION public.property_registration_ad_complete(
  _property_id uuid, _actor uuid, _version integer, _approval_id uuid
)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p public.properties; a public.property_registration_ads;
BEGIN
  SELECT * INTO p FROM public.properties WHERE id = _property_id FOR UPDATE;
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = p.id FOR UPDATE;
  IF NOT public.property_registration_ad_current(p, a, _actor, _version, _approval_id) THEN RETURN false; END IF;
  IF jsonb_array_length(a.approval->'pendingWithdrawals') > 0 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(a.approval->'targets') t
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a.approval->'sends') s
      WHERE s->>'brand' = t AND (s->>'accepted')::boolean)
  ) THEN RETURN false; END IF;
  UPDATE public.properties SET is_draft = false, registration_completed_at = now() WHERE id = p.id;
  RETURN true;
END $$;

-- The existing external worker consumes the exact serialized text reviewed in the wizard.
CREATE FUNCTION public.property_registration_ad_imobi_text(_property_id uuid, _brand text, _revision integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE p public.properties; a public.property_registration_ads;
BEGIN
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = _property_id;
  IF a.approval->>'integration' IS DISTINCT FROM 'imobi' OR a.approved_revision IS DISTINCT FROM _revision THEN RETURN NULL; END IF;
  SELECT * INTO p FROM public.properties WHERE id = _property_id;
  IF p.revision IS DISTINCT FROM _revision OR public.property_registration_ad_content(p) IS DISTINCT FROM a.approved_content THEN
    RAISE EXCEPTION 'Anúncio aprovado mudou antes do envio.' USING ERRCODE = '40001';
  END IF;
  RETURN a.approved_imobi->_brand;
END $$;

REVOKE ALL ON FUNCTION public.property_registration_ad_preview(jsonb),
  public.property_registration_ad_content(public.properties),
  public.property_registration_ad_can_edit(public.properties,uuid),
  public.property_registration_ad_save(uuid,uuid,integer,integer,jsonb,jsonb,jsonb,jsonb),
  public.property_registration_ad_current(public.properties,public.property_registration_ads,uuid,integer,uuid),
  public.property_registration_ad_request(uuid,uuid,integer,uuid,text),
  public.property_registration_ad_complete(uuid,uuid,integer,uuid),
  public.property_registration_ad_imobi_text(uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.property_registration_ad_preview(jsonb),
  public.property_registration_ad_content(public.properties),
  public.property_registration_ad_can_edit(public.properties,uuid),
  public.property_registration_ad_save(uuid,uuid,integer,integer,jsonb,jsonb,jsonb,jsonb),
  public.property_registration_ad_current(public.properties,public.property_registration_ads,uuid,integer,uuid),
  public.property_registration_ad_request(uuid,uuid,integer,uuid,text),
  public.property_registration_ad_complete(uuid,uuid,integer,uuid),
  public.property_registration_ad_imobi_text(uuid,text,integer) TO service_role;

-- Shared across instances. One counter per actor plus one for the project.
CREATE TABLE public.property_ad_ai_limits (
  actor uuid PRIMARY KEY,
  usage_day date NOT NULL,
  attempts integer NOT NULL
);
ALTER TABLE public.property_ad_ai_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY meta_reviewer_block ON public.property_ad_ai_limits AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.property_ad_ai_limits AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
REVOKE ALL ON public.property_ad_ai_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.property_ad_ai_claim(_actor uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  project uuid := '00000000-0000-0000-0000-000000000000';
  current_usage integer;
BEGIN
  INSERT INTO public.property_ad_ai_limits(actor, usage_day, attempts) VALUES (_actor,today,0),(project,today,0)
    ON CONFLICT (actor) DO NOTHING;
  PERFORM 1 FROM public.property_ad_ai_limits WHERE actor IN (_actor,project) ORDER BY actor FOR UPDATE;
  SELECT attempts INTO current_usage FROM public.property_ad_ai_limits WHERE actor = _actor AND usage_day = today;
  IF current_usage >= 20 THEN RETURN false; END IF;
  SELECT attempts INTO current_usage FROM public.property_ad_ai_limits WHERE actor = project AND usage_day = today;
  IF current_usage >= 200 THEN RETURN false; END IF;
  UPDATE public.property_ad_ai_limits SET attempts = CASE WHEN usage_day = today THEN attempts + 1 ELSE 1 END, usage_day = today
    WHERE actor IN (_actor,project);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.property_ad_ai_claim(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.property_ad_ai_claim(uuid) TO service_role;

-- For a terminal send failure the operator can wake only the failed job of
-- the currently approved version. Reference conflicts stay terminal.
CREATE FUNCTION public.property_registration_ad_imobi_retry(
  _property_id uuid, _actor uuid, _brand text, _revision integer
)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p public.properties; a public.property_registration_ads;
  publication public.property_provider_publications;
  retried uuid;
BEGIN
  SELECT * INTO p FROM public.properties WHERE id = _property_id FOR UPDATE;
  SELECT * INTO a FROM public.property_registration_ads WHERE property_id = p.id FOR UPDATE;
  IF p.archived_at IS NOT NULL OR p.removal_state IS NOT NULL OR
    a.approval->>'integration' IS DISTINCT FROM 'imobi' OR
    p.revision IS DISTINCT FROM _revision OR a.approved_revision IS DISTINCT FROM p.revision OR
    public.property_registration_ad_content(p) IS DISTINCT FROM a.approved_content OR
    NOT coalesce(a.approval->'targets' ? _brand, false)
  THEN RAISE EXCEPTION 'A versão aprovada para esse destino mudou.' USING ERRCODE = '40001'; END IF;
  IF NOT public.has_role(_actor,'admin') AND NOT EXISTS (
    SELECT 1 FROM public.user_agencies u WHERE u.user_id = _actor AND u.agency::text IN (_brand,'ambas')
  ) THEN RAISE EXCEPTION 'Sem permissão para o destino.'; END IF;
  SELECT * INTO publication FROM public.property_provider_publications
    WHERE property_id = p.id AND provider::text = _brand FOR UPDATE;
  IF NOT FOUND OR NOT publication.enabled OR publication.desired_availability IS DISTINCT FROM 'visible'
    OR publication.status IS DISTINCT FROM 'error' THEN RETURN false; END IF;
  UPDATE public.property_sync_jobs SET status = 'pending', attempts = 0, finished_at = NULL,
    next_run_at = now(), updated_at = now()
    WHERE property_id = p.id AND provider::text = _brand AND action = 'publish'
    AND status = 'failed' AND requested_revision = p.revision AND superseded_by IS NULL
    AND publication_intent_revision = publication.publication_intent_revision
    AND last_error_category IS DISTINCT FROM 'conflict'
    RETURNING id INTO retried;
  IF retried IS NULL THEN RETURN false; END IF;
  UPDATE public.property_provider_publications SET status = 'pending', updated_at = now()
    WHERE id = publication.id;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.property_registration_ad_imobi_retry(uuid,uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.property_registration_ad_imobi_retry(uuid,uuid,text,integer) TO service_role;
