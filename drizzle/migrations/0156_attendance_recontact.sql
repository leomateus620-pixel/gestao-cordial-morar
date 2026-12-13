-- A manual intake always resolves under the same transaction, including the first contact.
-- Site / platform ingestion runs with its own privileged routines and is unaffected.
CREATE TABLE attendance_crm.contact_receipts (
  actor_id uuid NOT NULL,
  request_id uuid NOT NULL,
  digest bytea NOT NULL,
  creating_xid xid8 NOT NULL DEFAULT pg_current_xact_id(),
  attendance_id uuid REFERENCES public.attendances(id) ON DELETE SET NULL,
  broker_id uuid,
  event_id uuid UNIQUE REFERENCES public.attendance_history(id) ON DELETE SET NULL,
  outcome text CHECK (outcome IN ('created','contact_registered')),
  historical_only int NOT NULL DEFAULT 0,
  mail_state text CHECK (mail_state IN ('pending','queued','skipped')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(actor_id,request_id)
);
CREATE INDEX contact_mail_waiting ON attendance_crm.contact_receipts(recorded_at) WHERE mail_state='pending';
CREATE INDEX attendance_contact_events ON public.attendance_history(attendance_id,created_at DESC,id DESC)
 WHERE event_type='customer_recontact';
ALTER TABLE attendance_crm.contact_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_receipt ON attendance_crm.contact_receipts TO attendance_crm_link_writer
 USING (actor_id=auth.uid() AND attendance_crm.can_use())
 WITH CHECK (actor_id=auth.uid() AND attendance_crm.can_use());
CREATE POLICY meta_reviewer_block ON attendance_crm.contact_receipts AS RESTRICTIVE TO authenticated
 USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON attendance_crm.contact_receipts AS RESTRICTIVE TO authenticated
 USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
REVOKE ALL ON attendance_crm.contact_receipts FROM PUBLIC,authenticated,anon;
GRANT INSERT,UPDATE,SELECT ON attendance_crm.contact_receipts TO attendance_crm_link_writer;
--> statement-breakpoint
-- Neither a client-set GUC nor the obsolete p_id=NULL RPC can open the insert path.
-- Only the private writer can create the uncommitted receipt checked here.
CREATE FUNCTION attendance_crm.creating_contact() RETURNS boolean
 LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT FROM attendance_crm.contact_receipts
   WHERE actor_id=auth.uid() AND outcome IS NULL AND creating_xid=pg_current_xact_id_if_assigned())
$$;
REVOKE ALL ON FUNCTION attendance_crm.creating_contact() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION attendance_crm.creating_contact() TO authenticated;
CREATE POLICY authenticated_contact_entry ON public.attendances AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (current_user='attendance_crm_link_writer' AND attendance_crm.creating_contact());
--> statement-breakpoint
-- "Ambas" stays separate from both concrete brands. The existing membership
-- function plus list_assignable_brokers enforce the caller/broker intersection.
CREATE FUNCTION attendance_crm.contact_agency(actor uuid, agency text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT agency IN ('ambas','cordial','morar') AND public.has_notification_agency_access(actor,agency)
$$;
CREATE FUNCTION attendance_crm.contact_phone(value text) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN key ~ '^br:[1-9][0-9]{9,10}$' OR (key ~ '^international:[1-9][0-9]{9,14}$' AND key NOT LIKE 'international:55%')
   THEN key END FROM (SELECT public.meta_phone_identity(value) key) k
$$;
CREATE FUNCTION attendance_crm.contact_email(value text) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT nullif(lower(btrim(value)), '')
$$;
CREATE FUNCTION attendance_crm.contact_broker(broker uuid, agency text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT attendance_crm.contact_agency(broker,agency)
   AND (public.has_role(broker,'corretor') OR public.has_role(broker,'admin'))
   AND NOT public.has_role(broker,'meta_reviewer')
   AND NOT public.has_role(broker,'atendimentos_viewer')
$$;
REVOKE ALL ON FUNCTION attendance_crm.contact_agency(uuid,text),attendance_crm.contact_phone(text),
 attendance_crm.contact_email(text),attendance_crm.contact_broker(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION attendance_crm.contact_agency(uuid,text),attendance_crm.contact_phone(text),
 attendance_crm.contact_email(text),attendance_crm.contact_broker(uuid,text) TO attendance_crm_link_writer;
--> statement-breakpoint
-- This compatibility search remains a hint only. The earlier definer ignored both
-- client and attendance RLS. Preserve its result shape without disclosing another book.
CREATE OR REPLACE FUNCTION public.find_attendance_contact_matches(_phone text,_email text,_document text)
 RETURNS TABLE(source text,id uuid,cliente_nome text,telefone text,email text,corretor_id text,
   corretor_nome text,status text,pipeline_stage text,imobiliaria text,created_at timestamptz,updated_at timestamptz)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
 k text:=public.phone_key(_phone);
 e text:=nullif(lower(btrim(_email)),'');
 doc text:=regexp_replace(_document,'[^0-9]','','g');
BEGIN
 IF auth.uid() IS NULL OR attendance_crm.can_use() IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 RETURN QUERY SELECT 'attendance'::text,a.id,a.cliente_nome,a.telefone,a.email,a.corretor_id,a.corretor_nome,
   a.status,a.pipeline_stage::text,a.imobiliaria,a.created_at,a.updated_at
 FROM public.attendances a
 WHERE (k=public.phone_key(a.telefone) OR e=lower(btrim(a.email)))
 ORDER BY a.id LIMIT 20;
 RETURN QUERY SELECT 'client'::text,c.id,c.full_name,c.phone,c.email,NULL::text,NULL::text,
   NULL::text,NULL::text,c.brand,c.created_at,c.updated_at FROM public.clients c
 WHERE public.current_user_has_notification_agency_access(c.brand)
 AND (k=public.phone_key(c.phone) OR e=lower(btrim(c.email)) OR
   (length(doc)>=11 AND regexp_replace(c.document,'[^0-9]','','g')=doc))
 ORDER BY c.id LIMIT 5;
END
$$;
REVOKE ALL ON FUNCTION public.find_attendance_contact_matches(text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.find_attendance_contact_matches(text,text,text) TO authenticated;
--> statement-breakpoint
-- One resolver for preview AND write. Can see a collision outside the caller's
-- book, but returns neither its identifier, owner, contents, date nor count.
CREATE FUNCTION attendance_crm.resolve_contact(hint jsonb, writing boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid();
 agency text:=hint->>'imobiliaria'; purpose text:=hint->>'finalidade';
 broker uuid:=nullif(hint->>'corretor_id','')::uuid;
 customer uuid:=nullif(hint->>'cliente_id','')::uuid;
 v_phone text:=attendance_crm.contact_phone(hint->>'telefone');
 mail text:=attendance_crm.contact_email(hint->>'email');
 client_name text:=lower(regexp_replace(btrim(hint->>'cliente_nome'),'\s+',' ','g'));
 person public.clients; a public.attendances;
 profiles jsonb:='[]'; candidates jsonb:='[]'; checks jsonb:='[]';
 visible_clients uuid[]:='{}'; linked uuid; verified_customer boolean:=false;
 same_client boolean; strong boolean; exact_phone boolean; exact_mail boolean; conflict boolean;
 closed boolean; mine boolean; legacy boolean; assigned boolean;
 card_count int; has_main boolean; links uuid[]; last_contact timestamptz;
 locked_key bigint; resolution text; token text;
BEGIN
 IF actor IS NULL OR attendance_crm.can_use() IS NOT TRUE OR
    attendance_crm.contact_agency(actor,agency) IS NOT TRUE
 THEN RAISE insufficient_privilege; END IF;
 IF purpose IS NULL OR purpose NOT IN ('compra','aluguel','ambos') OR
    (v_phone IS NULL AND mail IS NULL AND customer IS NULL) OR
    length(mail)>254 OR (mail IS NOT NULL AND mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
 THEN RAISE EXCEPTION 'Revise a finalidade, o DDD e o e-mail.' USING ERRCODE='22023'; END IF;
 IF broker IS NOT NULL AND (attendance_crm.contact_broker(broker,agency) IS NOT TRUE
     OR NOT EXISTS (SELECT FROM public.list_assignable_brokers(agency) b WHERE b.id=broker))
 THEN RAISE insufficient_privilege; END IF;

 -- Lock all volunteered identifiers in the same order, not one concatenated
 -- fingerprint. A competing first intake can omit the email or the broker.
 IF writing THEN
   FOR locked_key IN SELECT DISTINCT hashtextextended(agency||':'||v, 20261213) FROM
     unnest(ARRAY[v_phone,'mail:'||mail]) v WHERE v IS NOT NULL ORDER BY 1
   LOOP PERFORM pg_advisory_xact_lock(locked_key); END LOOP;
 END IF;
 FOR person IN
   SELECT c.* FROM public.clients c WHERE
     (c.brand=agency OR (c.brand='ambas' AND attendance_crm.contact_agency(actor,c.brand)))
     AND (c.created_by=actor OR c.assigned_broker_id=actor::text OR public.has_role(actor,'admin') OR public.has_role(actor,'secretaria'))
     AND (c.id=customer OR attendance_crm.contact_phone(c.phone)=v_phone OR attendance_crm.contact_email(c.email)=mail)
     ORDER BY c.id
 LOOP
   IF writing THEN
     PERFORM 1 FROM public.clients c WHERE c.id=person.id AND c.updated_at=person.updated_at FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Cadastro alterado. Revise o cliente.' USING ERRCODE='40001'; END IF;
   END IF;
   IF person.id=customer THEN
     verified_customer:=coalesce(attendance_crm.contact_phone(person.phone)=v_phone,false)
        OR coalesce(attendance_crm.contact_email(person.email)=mail,false);
   END IF;
   checks:=checks||jsonb_build_array(jsonb_build_array(person.id,person.brand,person.updated_at));
   visible_clients:=array_append(visible_clients,person.id);
   profiles:=profiles||jsonb_build_array(jsonb_build_object('id',person.id,'name',person.full_name));
 END LOOP;
 IF customer IS NOT NULL AND NOT customer=ANY(visible_clients) THEN RAISE insufficient_privilege; END IF;

 -- Different inputs (e.g. phone vs email) can refer to the same customer.
 -- Take the canonical locks after the contact locks, never in the reverse order.
 IF writing THEN
   FOR locked_key IN SELECT DISTINCT hashtextextended(agency||':client:'||id::text, 20261214)
       FROM unnest(visible_clients) id ORDER BY 1
   LOOP PERFORM pg_advisory_xact_lock(locked_key); END LOOP;
 END IF;

 FOR a IN SELECT r.* FROM public.attendances r WHERE
   r.imobiliaria=agency AND (r.finalidade=purpose OR r.finalidade='ambos' OR purpose='ambos')
   AND (customer IN (r.cliente_id,r.cliente_convertido_id)
      OR attendance_crm.contact_phone(r.telefone)=v_phone OR attendance_crm.contact_email(r.email)=mail
      OR public.phone_key(r.telefone)=public.phone_key(hint->>'telefone')
      OR coalesce(r.cliente_id,r.cliente_convertido_id)=ANY(visible_clients))
   ORDER BY r.id
 LOOP
   linked:=coalesce(a.cliente_id,a.cliente_convertido_id);
   same_client:=coalesce(linked=customer,false);
   exact_phone:=coalesce(attendance_crm.contact_phone(a.telefone)=v_phone,false);
   exact_mail:=coalesce(attendance_crm.contact_email(a.email)=mail,false);
   strong:=same_client OR exact_phone OR exact_mail;
   legacy:=NOT strong AND NOT coalesce(linked=ANY(visible_clients),false);
   IF NOT public.attendance_can_access(a.id) THEN
     IF NOT legacy THEN RETURN jsonb_build_object('kind','unavailable','candidates','[]'::jsonb,'clients','[]'::jsonb); END IF;
     CONTINUE;
   END IF;
   IF writing THEN
     PERFORM 1 FROM public.attendances r WHERE r.id=a.id AND r.updated_at=a.updated_at FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Atendimento alterado. Confira os dados.' USING ERRCODE='40001'; END IF;
   END IF;
   closed:=a.status IN ('fechado','perdido','arquivado') OR a.pipeline_stage::text IN ('perdido','arquivado') OR a.venda_id IS NOT NULL;
   assigned:=broker IS NOT NULL AND a.corretor_id=broker::text;
   mine:=coalesce(assigned,false);
   conflict:=NOT strong OR a.finalidade<>purpose OR cardinality(visible_clients)>1
     OR (customer IS NOT NULL AND linked IS NOT NULL AND NOT same_client)
     OR (linked IS NOT NULL AND cardinality(visible_clients)>0 AND NOT linked=ANY(visible_clients))
     OR (a.cliente_id IS NOT NULL AND a.cliente_convertido_id IS NOT NULL AND a.cliente_id<>a.cliente_convertido_id)
     OR (NOT same_client AND (
       (v_phone IS NOT NULL AND attendance_crm.contact_phone(a.telefone) IS NOT NULL AND NOT exact_phone)
       OR (mail IS NOT NULL AND attendance_crm.contact_email(a.email) IS NOT NULL AND NOT exact_mail)
       OR (nullif(client_name,'') IS NOT NULL AND lower(regexp_replace(btrim(a.cliente_nome),'\s+',' ','g'))<>client_name)));
   SELECT count(*),coalesce(bool_or(l.position=0),false),array_agg(l.id ORDER BY l.position)
     INTO card_count,has_main,links FROM attendance_crm.property_links l WHERE l.attendance_id=a.id;
   SELECT max((h.metadata->>'contactedAt')::timestamptz)
     INTO last_contact FROM public.attendance_history h WHERE h.attendance_id=a.id AND h.event_type='customer_recontact';
   candidates:=candidates||jsonb_build_array(jsonb_build_object(
     'id',a.id,'name',a.cliente_nome,'brokerId',a.corretor_id,'broker',a.corretor_nome,
     'stage',a.pipeline_stage,'status',a.status,'purpose',a.finalidade,'closed',closed,
     'sameBroker',mine,'conflict',conflict,'legacy',legacy,'lastContact',last_contact,
     'canRegister',mine AND NOT legacy AND (customer IS NULL OR linked IS NULL OR same_client),
     'canStart',mine AND closed AND NOT legacy AND (customer IS NULL OR linked IS NULL OR same_client),
     'canDistinguish',legacy OR (mine AND verified_customer AND linked IS NOT NULL AND NOT same_client),
     'linkedCount',card_count,'hasPrimary',has_main OR a.imovel_id IS NOT NULL OR nullif(a.imovel_ref,'') IS NOT NULL));
   checks:=checks||jsonb_build_array(jsonb_build_array(a.id,a.imobiliaria,a.finalidade,a.corretor_id,linked,
     a.status,a.pipeline_stage,closed,conflict,legacy,a.telefone,a.email,links,a.updated_at));
 END LOOP;
 -- One open negotiation anywhere in the authorized set takes precedence over
 -- the option to start again from an older closed record.
 IF EXISTS (SELECT FROM jsonb_array_elements(candidates) m WHERE NOT (m->>'closed')::boolean AND NOT (m->>'legacy')::boolean) THEN
    -- A shared number can only create a distinct card with a verified second
    -- canonical identity. A different name, broker or legacy hint cannot bypass it.
    SELECT jsonb_agg(m||jsonb_build_object('canStart',false,'canDistinguish',
       (m->>'canDistinguish')::boolean AND NOT EXISTS (
        SELECT FROM jsonb_array_elements(candidates) c WHERE NOT (c->>'legacy')::boolean
         AND ((c->>'canRegister')::boolean OR NOT (c->>'sameBroker')::boolean))) ORDER BY ord) INTO candidates
    FROM jsonb_array_elements(candidates) WITH ORDINALITY selected(m,ord);
 END IF;
 resolution:=CASE
   WHEN jsonb_array_length(candidates)=0 AND cardinality(visible_clients)>0 AND customer IS NULL THEN 'identity'
   WHEN jsonb_array_length(candidates)=0 THEN 'none'
   WHEN jsonb_array_length(candidates)>1 THEN 'review'
   WHEN (candidates->0->>'legacy')::boolean THEN 'review'
   WHEN NOT (candidates->0->>'sameBroker')::boolean THEN 'broker'
   WHEN (candidates->0->>'conflict')::boolean THEN 'review'
   WHEN (candidates->0->>'closed')::boolean THEN 'closed'
   ELSE 'match' END;
 token:=encode(sha256(convert_to(jsonb_build_array(actor,agency,purpose,broker,customer,
   v_phone,mail,client_name,visible_clients,checks)::text,'UTF8')),'hex');
 RETURN jsonb_build_object('kind',resolution,'candidates',candidates,'clients',profiles,'token',token);
END
$$;
REVOKE ALL ON FUNCTION attendance_crm.resolve_contact(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION attendance_crm.resolve_contact(jsonb,boolean) TO attendance_crm_link_writer;
--> statement-breakpoint
CREATE FUNCTION public.attendance_resolve_contact(p_identity jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR attendance_crm.can_use() IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 RETURN attendance_crm.resolve_contact(p_identity,false);
END
$$;
REVOKE ALL ON FUNCTION public.attendance_resolve_contact(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.attendance_resolve_contact(jsonb) TO authenticated;
--> statement-breakpoint
-- Lock the base property, then perform *all* catalog reads as the non-bypass
-- writer used by 0134. This helper returns no catalog fields.
CREATE FUNCTION attendance_crm.lock_contact_catalog(ids uuid[]) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.properties p WHERE p.id=ANY(ids) ORDER BY p.id FOR SHARE;
END
$$;
-- There are no direct history/notification insert policies for users. This is
-- private to the writer, with the author, assignment and recipient from the DB.
CREATE FUNCTION attendance_crm.append_contact(card uuid, details jsonb, origin uuid DEFAULT NULL) RETURNS uuid
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 a public.attendances; actor uuid:=auth.uid(); recipient uuid; assignee uuid;
 event uuid:=gen_random_uuid(); label text;
BEGIN
 IF actor IS NULL OR attendance_crm.can_use() IS NOT TRUE OR public.attendance_can_access(card) IS NOT TRUE
 THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO STRICT a FROM public.attendances WHERE id=card FOR UPDATE;
 SELECT nome INTO STRICT label FROM public.profiles WHERE id=actor;
 IF origin IS NOT NULL THEN
   IF public.attendance_can_access(origin) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
   INSERT INTO public.attendance_history(id,attendance_id,client_id,event_type,actor_id,actor_name,description,metadata,source)
   VALUES(event,card,a.cliente_id,'negotiation_origin',actor,label,'Novo atendimento com justificativa.',
     jsonb_build_object('originId',origin,'reason',details->>'reason','decision',details->>'intent'),'crm');
   RETURN event;
 END IF;
 recipient:=a.corretor_id::uuid;
 IF attendance_crm.contact_broker(recipient,a.imobiliaria) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 SELECT s.id INTO assignee FROM public.attendance_assignments s WHERE s.attendance_id=card
   AND s.broker_id=recipient AND s.superseded_at IS NULL AND s.cancelled_at IS NULL
   ORDER BY s.assigned_at DESC,s.id DESC LIMIT 1 FOR SHARE;
 IF assignee IS NULL THEN RAISE EXCEPTION 'Confira a atribuição do atendimento.'; END IF;
 INSERT INTO public.attendance_history(id,attendance_id,client_id,event_type,actor_id,actor_name,description,metadata,source,created_at)
   VALUES(event,card,coalesce(a.cliente_id,a.cliente_convertido_id),'customer_recontact',actor,label,details->>'summary',
     details||jsonb_build_object('brokerId',recipient,'agency',a.imobiliaria,'assignmentId',assignee),'crm',clock_timestamp());
 INSERT INTO public.notifications(user_id,tipo,titulo,mensagem,link,category,entity_type,entity_id,
   assignment_id,imobiliaria,actor_id,dedup_key,metadata)
 VALUES(recipient,'atendimento_novo_contato','Novo contato no atendimento','Confira a atualização no histórico.',
   '/atendimentos?id='||card::text||'&contato='||event::text,'attendance','attendance',card,
   assignee,a.imobiliaria,actor,'customer_recontact:'||event::text||':'||recipient::text,
   jsonb_build_object('contactEventId',event));
 RETURN event;
END
$$;
REVOKE ALL ON FUNCTION attendance_crm.lock_contact_catalog(uuid[]),attendance_crm.append_contact(uuid,jsonb,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION attendance_crm.lock_contact_catalog(uuid[]),attendance_crm.append_contact(uuid,jsonb,uuid)
 TO attendance_crm_link_writer;
--> statement-breakpoint
-- Preserve 0134's entry point, writer, catalog checks, allowed fields, row lock,
-- expected IDs and version. A card can now have secondaries with no principal.
-- CREATE OR REPLACE retains the limited owner and the grants of the installed RPC.
CREATE OR REPLACE FUNCTION public.attendance_save_with_linked_properties(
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
  secondary_only boolean := p_fields @> '{"_secondary_only": true}'::jsonb;
  replace_links boolean;
  cols text; vals text;
  writable constant text[] := ARRAY['cliente_id','cliente_nome','telefone','email','contato_preferencial','origem','fonte_prospeccao','imobiliaria','finalidade','tipo_imovel','dormitorios','bairro_interesse','orcamento_min','orcamento_max','interesse_descricao','corretor_id','corretor_nome','prioridade','status','pipeline_stage','proximo_retorno','proximo_passo','observacoes','historico_inicial','motivo_perda','convertido_em_cliente','cliente_convertido_id'];
  primary_fields constant text[] := ARRAY['imovel_id','imovel_ref','imovel_codigo','imovel_descricao','imovel_endereco','imovel_bairro','imovel_cidade','imovel_tipo','imovel_valor'];
BEGIN
  IF attendance_crm.can_use() IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  IF secondary_only THEN p_fields := p_fields - '_secondary_only'; END IF;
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

  -- The opt-in is restricted to a card which already has no primary.
  -- Editing cannot demote an existing principal using this option.
  IF secondary_only AND (p_id IS NULL OR prior_main.id IS NOT NULL OR a.imovel_id IS NOT NULL
                         OR nullif(btrim(a.imovel_ref),'') IS NOT NULL) THEN
    RAISE EXCEPTION 'Confira o imóvel principal neste atendimento.';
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
       (NOT secondary_only AND cardinality(desired_links)=0 AND link.id IS DISTINCT FROM prior_main.id) THEN
      SELECT * INTO prop FROM attendance_crm.catalog(agency,purpose) p WHERE p.id=link.property_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Revise os imóveis indisponíveis ou incompatíveis com a imobiliária e a finalidade.'; END IF;
      IF NOT secondary_only AND cardinality(desired_links)=0 THEN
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

  -- Promoting the first existing secondary changes its role, even if the
  -- ordered IDs are identical. Handle that change under the same row lock.
  replace_links := existing IS DISTINCT FROM desired_links OR
    (NOT secondary_only AND prior_main.id IS NULL AND cardinality(desired_links)>0);
  SELECT string_agg(format('%I',k),',' ORDER BY k),string_agg(format('f.%I',k),',' ORDER BY k)
    INTO cols,vals FROM jsonb_object_keys(p_fields) k;
  IF p_id IS NULL THEN
    IF cols IS NULL THEN RAISE EXCEPTION 'Informe os dados do atendimento.'; END IF;
    EXECUTE format('INSERT INTO public.attendances(created_by,%s) SELECT auth.uid(),%s FROM jsonb_populate_record(NULL::public.attendances,$1) f RETURNING *',cols,vals)
      INTO STRICT a USING p_fields;
  ELSIF cols IS NOT NULL THEN
    EXECUTE format('UPDATE public.attendances SET (%s)=(SELECT %s FROM jsonb_populate_record(NULL::public.attendances,$1) f) WHERE id=$2 RETURNING *',cols,vals)
      INTO STRICT a USING p_fields,p_id;
  ELSIF replace_links THEN
    UPDATE public.attendances SET updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO STRICT a;
  END IF;

  IF replace_links THEN
    DELETE FROM attendance_crm.property_links WHERE attendance_id=a.id;
    INSERT INTO attendance_crm.property_links(id,attendance_id,property_id,position)
      SELECT chosen.id,a.id,chosen.property_id,(chosen.ord - CASE WHEN secondary_only THEN 0 ELSE 1 END)::smallint
      FROM unnest(desired_links,desired_properties) WITH ORDINALITY chosen(id,property_id,ord);
  END IF;
  RETURN (SELECT jsonb_object_agg(k,v) FROM jsonb_each(to_jsonb(a)) AS result(k,v)
    WHERE k=ANY(writable || primary_fields || ARRAY['id','created_by','created_at','updated_at']));
END
$$;
--> statement-breakpoint
-- The outer function runs as 0134's non-login / non-bypass writer. The only
-- INSERT into attendances, with or without properties, is the original 0134 RPC.
GRANT CREATE ON SCHEMA public TO attendance_crm_link_writer;
CREATE FUNCTION public.attendance_record_contact(p_fields jsonb,p_interests uuid[],p_submission jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid(); broker uuid:=nullif(p_fields->>'corretor_id','')::uuid;
 agency text:=p_fields->>'imobiliaria'; purpose text:=p_fields->>'finalidade';
 op uuid:=(p_submission->>'requestId')::uuid; intent text:=p_submission->>'intent';
 target uuid:=(p_submission->>'attendanceId')::uuid;
 chosen uuid:=(p_submission->>'primaryId')::uuid;
 contact_time timestamptz:=(p_submission->>'contactedAt')::timestamptz;
 summary text:=nullif(btrim(p_submission->>'summary'),''); wanted text:=nullif(btrim(p_submission->>'requests'),'');
 reason text:=nullif(btrim(p_submission->>'reason'),''); channel text:=p_submission->>'channel';
 rec attendance_crm.contact_receipts; request_hash bytea; broker_name text;
 decision jsonb; candidate jsonb; row_data jsonb; a public.attendances; result text; event uuid;
 ids uuid[]; pid uuid; existing uuid[]; existing_ids uuid[]; additions uuid[]:='{}';
 order_json jsonb:='[]'; props jsonb:='[]'; prop public.properties_catalog;
 ref text; brand text; max_add int; overflow int:=0; has_main boolean;
BEGIN
 IF actor IS NULL OR attendance_crm.can_use() IS NOT TRUE OR attendance_crm.contact_agency(actor,agency) IS NOT TRUE
 THEN RAISE insufficient_privilege; END IF;
 IF op IS NULL OR intent IS NULL OR intent NOT IN ('create','register','new_deal','distinct')
    OR jsonb_typeof(p_fields) IS DISTINCT FROM 'object' OR jsonb_typeof(p_submission) IS DISTINCT FROM 'object'
    OR p_interests IS NULL OR cardinality(p_interests)>5 OR array_position(p_interests,NULL) IS NOT NULL
    OR octet_length(p_fields::text)>65536 OR octet_length(p_submission::text)>16384
 THEN RAISE EXCEPTION 'Confira os dados deste contato.' USING ERRCODE='22023'; END IF;
 SELECT coalesce(array_agg(id ORDER BY first_idx),'{}') INTO ids FROM
   (SELECT id,min(ord) first_idx FROM unnest(p_interests) WITH ORDINALITY x(id,ord) GROUP BY id) unique_ids;
 IF chosen IS NOT NULL AND NOT chosen=ANY(ids) THEN RAISE EXCEPTION 'Selecione um imóvel de interesse válido.'; END IF;
 request_hash:=sha256(convert_to(jsonb_build_array(p_fields,ids,p_submission-'token')::text,'UTF8'));
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text||':'||op::text, 156));
 SELECT * INTO rec FROM attendance_crm.contact_receipts WHERE actor_id=actor AND request_id=op;
 IF FOUND THEN
   IF rec.digest<>request_hash OR rec.outcome IS NULL THEN RETURN jsonb_build_object('kind','needs_review','reason','request'); END IF;
   IF rec.attendance_id IS NULL OR NOT EXISTS (SELECT FROM public.attendances x WHERE x.id=rec.attendance_id
      AND x.corretor_id IS NOT DISTINCT FROM rec.broker_id::text AND x.imobiliaria=agency)
   THEN RAISE insufficient_privilege; END IF;
   RETURN jsonb_build_object('kind',rec.outcome,'id',rec.attendance_id,'eventId',rec.event_id,
     'historicalOnly',rec.historical_only,'replayed',true);
 END IF;
 decision:=attendance_crm.resolve_contact(p_fields,true);
 IF decision->>'kind' IN ('unavailable','broker','identity') OR decision->>'token' IS NULL
   OR decision->>'token' IS DISTINCT FROM p_submission->>'token'
 THEN RETURN jsonb_build_object('kind','needs_review','reason','changed'); END IF;
 IF broker IS NOT NULL THEN
   SELECT b.nome INTO STRICT broker_name FROM public.list_assignable_brokers(agency) b WHERE b.id=broker;
 END IF;
 SELECT v INTO candidate FROM jsonb_array_elements(decision->'candidates') v WHERE v->>'id'=target::text;
 IF intent='create' THEN
   IF decision->>'kind'<>'none' OR target IS NOT NULL THEN RETURN jsonb_build_object('kind','needs_review','reason','changed'); END IF;
 ELSIF candidate IS NULL THEN RETURN jsonb_build_object('kind','needs_review','reason','changed');
 ELSIF intent='register' THEN
   IF (candidate->>'canRegister')::boolean IS NOT TRUE OR broker IS NULL OR
     ((decision->>'kind' IN ('review','closed')) AND (p_submission->>'confirmed') IS DISTINCT FROM 'true')
   THEN RETURN jsonb_build_object('kind','needs_review','reason','identity'); END IF;
   IF contact_time IS NULL OR NOT isfinite(contact_time) OR contact_time>clock_timestamp()+interval '5 minutes'
      OR channel IS NULL OR channel NOT IN ('whatsapp','ligacao','email','instagram','indicacao','site','portal','presencial','porta_fria','patrocinio','outro')
      OR summary IS NULL OR length(summary)>3000 OR length(wanted)>2000
   THEN RAISE EXCEPTION 'Revise a data, o canal e o resumo do contato.' USING ERRCODE='22023'; END IF;
   SELECT * INTO STRICT a FROM public.attendances WHERE id=target AND corretor_id=broker::text
      AND imobiliaria=agency AND finalidade=candidate->>'purpose' FOR UPDATE;
   IF contact_time<date_trunc('minute',a.created_at) THEN RETURN jsonb_build_object('kind','needs_review','reason','time'); END IF;
   purpose:=a.finalidade;
 ELSE
   IF reason IS NULL OR length(reason) NOT BETWEEN 5 AND 240 OR (p_submission->>'confirmed') IS DISTINCT FROM 'true'
      OR EXISTS (SELECT FROM jsonb_array_elements(decision->'candidates') m WHERE
          NOT (m->>'closed')::boolean AND NOT (m->>'legacy')::boolean AND
          (intent='new_deal' OR NOT (m->>'conflict')::boolean OR NOT (m->>'sameBroker')::boolean))
      OR (intent='new_deal' AND NOT (candidate->>'canStart')::boolean)
      OR (intent='distinct' AND (NOT (candidate->>'canDistinguish')::boolean
           OR EXISTS (SELECT FROM jsonb_array_elements(decision->'candidates') c WHERE (c->>'canRegister')::boolean)))
   THEN RETURN jsonb_build_object('kind','needs_review','reason','identity'); END IF;
 END IF;
 -- Read all interests from the current authorized catalog, even the ones beyond
 -- active capacity. Fail the entire operation with the selected ID on any change.
 PERFORM attendance_crm.lock_contact_catalog(ids);
 FOREACH pid IN ARRAY ids LOOP
   SELECT * INTO prop FROM attendance_crm.catalog(agency,purpose) p WHERE p.id=pid;
   IF NOT FOUND THEN RETURN jsonb_build_object('kind','needs_review','reason','property','propertyId',pid); END IF;
   SELECT d.code,d.brand INTO ref,brand FROM attendance_crm.display_code(prop,agency) d;
   IF broker IS NOT NULL AND NOT EXISTS (
     SELECT FROM unnest(ARRAY['cordial','morar']) b WHERE b=ANY(prop.providers) AND (agency='ambas' OR b=agency)
      AND (brand IS NULL OR brand=b) AND attendance_crm.contact_agency(actor,b) AND attendance_crm.contact_agency(broker,b))
   THEN RETURN jsonb_build_object('kind','needs_review','reason','property','propertyId',pid); END IF;
   props:=props||jsonb_build_array(jsonb_build_object('id',pid,'code',ref,'brand',coalesce(brand,agency),
      'title',attendance_crm.title(prop)));
   order_json:=order_json||jsonb_build_array(jsonb_build_object('propertyId',pid));
 END LOOP;
 IF intent='register' THEN
   SELECT coalesce(array_agg(id ORDER BY position),'{}'),coalesce(array_agg(property_id ORDER BY position),'{}'),
     coalesce(bool_or(position=0),false) INTO existing,existing_ids,has_main
     FROM attendance_crm.property_links WHERE attendance_id=a.id;
   IF chosen IS NOT NULL AND (has_main OR a.imovel_id IS NOT NULL OR nullif(a.imovel_ref,'') IS NOT NULL)
   THEN RETURN jsonb_build_object('kind','needs_review','reason','changed'); END IF;
   max_add:=greatest(0,5-cardinality(existing));
   IF chosen IS NOT NULL AND max_add>0 AND NOT coalesce(chosen=ANY(existing_ids),false) THEN additions:=ARRAY[chosen]; END IF;
   FOREACH pid IN ARRAY ids LOOP
     IF coalesce(pid=ANY(existing_ids),false) OR pid=ANY(additions) THEN CONTINUE; END IF;
     IF cardinality(additions)<max_add THEN additions:=array_append(additions,pid); ELSE overflow:=overflow+1; END IF;
   END LOOP;
   IF chosen IS NOT NULL AND NOT (chosen=ANY(additions) OR coalesce(chosen=ANY(existing_ids),false)) THEN
     RETURN jsonb_build_object('kind','needs_review','reason','changed');
   END IF;
 END IF;
 INSERT INTO attendance_crm.contact_receipts(actor_id,request_id,digest,broker_id) VALUES(actor,op,request_hash,broker);
 IF intent='register' THEN
   IF chosen IS NOT NULL OR cardinality(additions)>0 THEN
     order_json:=CASE WHEN chosen IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('propertyId',chosen)) END;
     order_json:=order_json||coalesce((SELECT jsonb_agg(jsonb_build_object('linkId',l.id) ORDER BY l.position)
        FROM attendance_crm.property_links l WHERE l.attendance_id=a.id AND (chosen IS NULL OR l.property_id IS DISTINCT FROM chosen)),'[]');
     order_json:=order_json||coalesce((SELECT jsonb_agg(jsonb_build_object('propertyId',id) ORDER BY idx)
        FROM unnest(additions) WITH ORDINALITY p(id,idx) WHERE id IS DISTINCT FROM chosen),'[]');
     PERFORM public.attendance_save_with_linked_properties(a.id,
       CASE WHEN NOT has_main AND chosen IS NULL THEN '{"_secondary_only":true}'::jsonb ELSE '{}'::jsonb END,
       existing,order_json,a.updated_at);
   END IF;
   event:=attendance_crm.append_contact(a.id,jsonb_build_object(
     'contactedAt',contact_time,'channel',channel,'summary',summary,'requests',wanted,'properties',props,
     'historicalOnly',overflow,'purpose',purpose,'reviewed',decision->>'kind'<>'match'));
   result:='contact_registered';
 ELSE
   IF nullif(btrim(p_fields->>'cliente_nome'),'') IS NULL OR attendance_crm.contact_phone(p_fields->>'telefone') IS NULL
      OR p_fields->>'status' NOT IN ('novo','em_atendimento','aguardando_retorno','visita_agendada','proposta_enviada','negociacao','fechado','perdido','sem_retorno','arquivado')
      OR p_fields->>'prioridade' NOT IN ('baixa','media','alta','urgente')
      OR p_fields->>'contato_preferencial' NOT IN ('whatsapp','ligacao','email')
      OR p_fields->>'origem' NOT IN ('whatsapp','ligacao','email','instagram','indicacao','site','portal','presencial','porta_fria','patrocinio','outro')
   THEN RAISE EXCEPTION 'Revise os dados do atendimento.' USING ERRCODE='22023'; END IF;
   row_data:=public.attendance_save_with_linked_properties(NULL,
     p_fields||jsonb_build_object('corretor_nome',broker_name,'corretor_id',broker,
        'cliente_convertido_id',p_fields->'cliente_id','convertido_em_cliente',(p_fields->>'cliente_id') IS NOT NULL),
     '{}',order_json,NULL);
   a.id:=(row_data->>'id')::uuid;
   IF target IS NOT NULL THEN
     event:=attendance_crm.append_contact(a.id,jsonb_build_object('reason',reason,'intent',intent),target);
   END IF;
   result:='created';
 END IF;
 UPDATE attendance_crm.contact_receipts SET attendance_id=a.id,event_id=event,outcome=result,
    historical_only=overflow,mail_state=CASE WHEN result='contact_registered' THEN 'pending' END
    WHERE actor_id=actor AND request_id=op;
 RETURN jsonb_build_object('kind',result,'id',a.id,'eventId',event,'historicalOnly',overflow,'replayed',false);
EXCEPTION WHEN serialization_failure THEN
 RETURN jsonb_build_object('kind','needs_review','reason','changed');
END
$$;
ALTER FUNCTION public.attendance_record_contact(jsonb,uuid[],jsonb) OWNER TO attendance_crm_link_writer;
REVOKE CREATE ON SCHEMA public FROM attendance_crm_link_writer;
REVOKE ALL ON FUNCTION public.attendance_record_contact(jsonb,uuid[],jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.attendance_record_contact(jsonb,uuid[],jsonb) TO authenticated;
--> statement-breakpoint
-- A later reassignment must not keep exposing a contact link or an interest
-- snapshot to a user who no longer has the corresponding scope.
CREATE FUNCTION attendance_crm.recontact_is_current(card uuid, assignment uuid, agency text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND attendance_crm.can_use()
   AND attendance_crm.contact_broker(auth.uid(),agency)
   AND EXISTS (
     SELECT FROM public.attendances a JOIN public.attendance_assignments s ON s.attendance_id=a.id
      WHERE a.id=card AND a.corretor_id=auth.uid()::text AND a.imobiliaria=agency
       -- The historical brand on legacy assignments may predate an authorized
       -- change. Use the current card + notification scope and the exact live
       -- assignment. A stale assignment must never grant access.
       AND s.id=assignment AND s.broker_id=auth.uid()
       AND s.superseded_at IS NULL AND s.cancelled_at IS NULL)
$$;
REVOKE ALL ON FUNCTION attendance_crm.recontact_is_current(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION attendance_crm.recontact_is_current(uuid,uuid,text) TO authenticated;
CREATE POLICY recontact_link_scope ON public.notifications AS RESTRICTIVE FOR SELECT TO authenticated
 USING (tipo IS DISTINCT FROM 'atendimento_novo_contato'
   OR attendance_crm.recontact_is_current(entity_id,assignment_id,imobiliaria));
--> statement-breakpoint
-- The bell, including unread totals and mark-read, uses SECURITY DEFINER readers.
-- RLS alone does not protect these paths. Extend exactly the installed predicate,
-- preserving signatures, result types, ownership, role guards and permissions (0091).
-- An unexpected definition aborts migration instead of weakening a changed reader.
DO $guard$
DECLARE
 reader regprocedure; definition text; body text;
 predicate constant text := 'public.has_notification_agency_access(auth.uid(), n.imobiliaria)';
 extra constant text := ' AND (n.tipo IS DISTINCT FROM ''atendimento_novo_contato'' OR attendance_crm.recontact_is_current(n.entity_id,n.assignment_id,n.imobiliaria))';
BEGIN
 FOREACH reader IN ARRAY ARRAY[
   'public.list_my_notifications(integer,timestamptz,uuid,text)'::regprocedure,
   'public.get_my_notification_summary()'::regprocedure,
   'public.get_notification_attendance_statuses(uuid[])'::regprocedure,
   'public.mark_notification_read(uuid)'::regprocedure,
   'public.mark_all_notifications_read()'::regprocedure
 ] LOOP
   SELECT pg_get_functiondef(oid),prosrc INTO STRICT definition,body
      FROM pg_proc WHERE oid=reader AND prosecdef;
   IF length(body)-length(replace(body,predicate,''))<>length(predicate)
      OR position('attendance_crm.recontact_is_current' IN body)>0 THEN
     RAISE EXCEPTION 'Confira o escopo de notificações em % antes de aplicar a migração.', reader;
   END IF;
   EXECUTE replace(definition,body,replace(body,predicate,predicate||extra));
 END LOOP;
 -- The contact alert is internal. Its event-specific link must never be copied
 -- to an external push queue which can be delivered after a portfolio transfer.
 IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.notifications'::regclass
     AND tgname='notifications_enqueue_push_trg' AND tgfoid='public.notifications_enqueue_push()'::regprocedure
     AND tgtype=5 AND tgqual IS NULL AND tgenabled='O') THEN
   RAISE EXCEPTION 'Confira o gatilho da fila de notificações antes de aplicar a migração.';
 END IF;
END
$guard$;
CREATE OR REPLACE TRIGGER notifications_enqueue_push_trg AFTER INSERT ON public.notifications FOR EACH ROW
 WHEN (NEW.tipo IS DISTINCT FROM 'atendimento_novo_contato') EXECUTE FUNCTION public.notifications_enqueue_push();
--> statement-breakpoint
CREATE POLICY recontact_history_scope ON public.attendance_history AS RESTRICTIVE FOR SELECT TO authenticated
 USING (CASE event_type
   WHEN 'negotiation_origin' THEN public.attendance_can_access((metadata->>'originId')::uuid)
   WHEN 'customer_recontact' THEN metadata->>'agency' IN ('cordial','morar','ambas')
     AND public.current_user_has_notification_agency_access(metadata->>'agency')
     AND EXISTS (SELECT FROM public.attendances a WHERE a.id=attendance_history.attendance_id
       AND a.imobiliaria=attendance_history.metadata->>'agency')
     AND NOT EXISTS (SELECT FROM jsonb_array_elements(metadata->'properties') p WHERE
       public.current_user_has_notification_agency_access(p->>'brand') IS NOT TRUE)
   ELSE true END);
--> statement-breakpoint
-- Recheck the recipient and the exact assignment before EVERY delivery attempt.
CREATE FUNCTION public.attendance_contact_email_allowed(p_event uuid,p_email text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT FROM attendance_crm.contact_receipts r
   JOIN public.attendance_history h ON h.id=r.event_id AND h.attendance_id=r.attendance_id
   JOIN public.attendances a ON a.id=r.attendance_id AND a.corretor_id=r.broker_id::text
   JOIN public.profiles p ON p.id=r.broker_id
   JOIN public.attendance_assignments s ON s.attendance_id=a.id AND s.id=(h.metadata->>'assignmentId')::uuid
   WHERE h.id=p_event AND h.event_type='customer_recontact' AND r.outcome='contact_registered'
     AND r.mail_state IN ('pending','queued') AND s.broker_id=r.broker_id AND s.cancelled_at IS NULL AND s.superseded_at IS NULL
     AND a.imobiliaria=h.metadata->>'agency' AND attendance_crm.contact_broker(r.broker_id,a.imobiliaria)
     AND attendance_crm.contact_email(p.email)=p_email AND p_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     AND NOT EXISTS (SELECT FROM public.email_send_log e WHERE e.message_id=p_event::text
          AND e.template_name='broker-recontact' AND e.status IN ('sent','suppressed','dlq','bounced','complained'))
     AND NOT EXISTS (SELECT FROM public.suppressed_emails WHERE email=p_email)
     AND NOT EXISTS (SELECT FROM public.email_unsubscribe_tokens WHERE email=p_email AND used_at IS NOT NULL))
$$;
-- Transfer the persisted receipt to the existing transactional queue atomically.
-- Delivery retries, sent confirmation, timeout and DLQ belong to /email/queue/process.
CREATE FUNCTION public.queue_attendance_contact_emails() RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 job record; unsubscribe text; message text:='Há uma nova atualização no histórico de um atendimento. Acesse Atendimentos no Gestão Cordial.';
 queued int:=0;
BEGIN
 FOR job IN
   SELECT r.event_id,r.broker_id,attendance_crm.contact_email(p.email) AS address FROM attendance_crm.contact_receipts r
     LEFT JOIN public.profiles p ON p.id=r.broker_id
     WHERE r.mail_state='pending' AND r.event_id IS NOT NULL
     ORDER BY r.recorded_at LIMIT 20 FOR UPDATE OF r SKIP LOCKED
 LOOP
   IF public.attendance_contact_email_allowed(job.event_id,job.address) IS NOT TRUE THEN
     UPDATE attendance_crm.contact_receipts SET mail_state='skipped' WHERE event_id=job.event_id;
     CONTINUE;
   END IF;
   INSERT INTO public.email_unsubscribe_tokens(email,token)
      VALUES(job.address,encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex'))
      ON CONFLICT(email) DO NOTHING;
   SELECT token INTO STRICT unsubscribe FROM public.email_unsubscribe_tokens WHERE email=job.address AND used_at IS NULL;
   INSERT INTO public.email_send_log(message_id,template_name,recipient_email,status)
     VALUES(job.event_id::text,'broker-recontact',job.address,'pending');
   PERFORM public.enqueue_email('transactional_emails',jsonb_build_object(
     'message_id',job.event_id,'to',job.address,'from','Gestão Cordial <noreply@cordialgestao.com>',
     'sender_domain','notify.cordialgestao.com','subject','Novo contato no atendimento',
     'html','<p>'||message||'</p>','text',message,'purpose','transactional','label','broker-recontact',
     'idempotency_key','customer_recontact:'||job.event_id::text||':'||job.broker_id::text,
     'unsubscribe_token',unsubscribe,'queued_at',clock_timestamp()));
   UPDATE attendance_crm.contact_receipts SET mail_state='queued' WHERE event_id=job.event_id;
   queued:=queued+1;
 END LOOP;
 RETURN queued;
END
$$;
REVOKE ALL ON FUNCTION public.queue_attendance_contact_emails(),public.attendance_contact_email_allowed(uuid,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_attendance_contact_emails(),public.attendance_contact_email_allowed(uuid,text) TO service_role;
--> statement-breakpoint
-- Keep list payloads bounded by the parent page. Never read all notes into a card.
CREATE FUNCTION public.attendance_card_activity(p_ids uuid[])
 RETURNS TABLE(attendance_id uuid,event_type text,description text,actor_name text,created_at timestamptz,
    last_contact timestamptz,contacts integer,stage_from text,stage_to text,stage_actor uuid,
    stage_actor_name text,stage_source text,stage_at timestamptz)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT a.id,h.event_type,CASE WHEN h.event_type<>'customer_recontact' THEN h.description END,
    h.actor_name,h.created_at,summary.last_contact,summary.contacts,
    transition.previous_value->>'pipeline_stage',transition.new_value->>'pipeline_stage',
    transition.actor_id,transition.actor_name,transition.source,transition.created_at
 FROM public.attendances a
 LEFT JOIN LATERAL (
    SELECT m.event_type,m.description,m.actor_name,m.created_at FROM public.attendance_history m
    WHERE m.attendance_id=a.id ORDER BY m.created_at DESC,m.id DESC LIMIT 1
 ) h ON true
 LEFT JOIN LATERAL (
    SELECT m.previous_value,m.new_value,m.actor_id,m.actor_name,m.source,m.created_at
    FROM public.attendance_history m
    WHERE m.attendance_id=a.id AND m.event_type='stage_change' AND m.new_value->>'pipeline_stage' IS NOT NULL
    ORDER BY m.created_at DESC,m.id DESC LIMIT 1
 ) transition ON true
 CROSS JOIN LATERAL (
    SELECT max((m.metadata->>'contactedAt')::timestamptz) AS last_contact,count(*)::integer AS contacts
    FROM public.attendance_history m WHERE m.attendance_id=a.id AND m.event_type='customer_recontact'
 ) summary
 WHERE a.id=ANY(p_ids) AND cardinality(p_ids)<=100 AND auth.uid() IS NOT NULL AND NOT public.is_meta_reviewer()
$$;
REVOKE ALL ON FUNCTION public.attendance_card_activity(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.attendance_card_activity(uuid[]) TO authenticated;
--> statement-breakpoint
NOTIFY pgrst,'reload schema';
