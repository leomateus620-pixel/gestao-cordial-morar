-- Entrada nativa pode começar com a pasta salva, sem produzir ou conferir documento.
-- Preserva as ACLs e os vínculos. O anexo externo continua exigindo conferência.
CREATE OR REPLACE FUNCTION public.rental_confirm_workflow_file(p_actor uuid, p_id uuid, p_document uuid, p_revision text, p_reviewed boolean, p_materialize jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE d public.rental_workspace_drafts; c public.rental_contracts; staged public.rental_workspace_files;
  doc public.rental_contract_documents; p public.rental_properties; t public.rental_tenants;
  g public.rental_guarantors; entry jsonb; rev text;
  for_inspection boolean := p_document IS NULL AND p_reviewed IS FALSE
    AND coalesce(p_materialize->>'purpose'='inspection',false);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  SELECT * INTO c FROM public.rental_contracts WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN
    SELECT * INTO d FROM public.rental_workspace_drafts WHERE id=p_id FOR UPDATE;
    IF NOT FOUND OR d.created_by<>p_actor OR NOT public.rental_workflow_actor_allowed(p_actor,d.brand::text,d.created_by) THEN
      RAISE EXCEPTION 'Rascunho sem acesso.' USING ERRCODE='42501';
    END IF;
    IF (NOT for_inspection AND p_reviewed IS NOT TRUE) OR p_materialize IS NULL OR d.revision::text IS DISTINCT FROM p_revision THEN
      RAISE EXCEPTION 'Salve a revisão atual antes de conferir.' USING ERRCODE='40001';
    END IF;
    IF NOT for_inspection THEN
      SELECT * INTO staged FROM public.rental_workspace_files WHERE id=p_document AND draft_id=p_id;
      IF NOT FOUND OR staged.category<>'contrato_aluguel'
        OR (staged.origin='gerado' AND staged.draft_revision<>d.revision)
        OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='rental-documents' AND name=staged.file_path) THEN
        RAISE EXCEPTION 'O contrato desta revisão ainda não foi registrado.' USING ERRCODE='22023';
      END IF;
    END IF;

    IF jsonb_typeof(p_materialize->'property') IS DISTINCT FROM 'object'
      OR jsonb_typeof(p_materialize->'contract') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Dados do aluguel incompletos. Salve o rascunho novamente.' USING ERRCODE='22023';
    END IF;
    p := jsonb_populate_record(NULL::public.rental_properties, p_materialize->'property');
    IF p.id IS NULL THEN p.id := gen_random_uuid(); END IF;
    IF EXISTS (SELECT 1 FROM public.rental_properties WHERE id=p.id) THEN
      IF NOT EXISTS (SELECT 1 FROM public.rental_properties WHERE id=p.id
        AND public.rental_workflow_actor_allowed(p_actor,brand::text,created_by)) THEN
        RAISE EXCEPTION 'Imóvel sem acesso.' USING ERRCODE='42501';
      END IF;
      PERFORM 1 FROM public.rental_properties WHERE id=p.id FOR UPDATE;
      UPDATE public.rental_properties SET (apelido,tipo,logradouro,numero,complemento,bairro,cidade,uf,cep,
        quartos,banheiros,vagas,area_m2,proprietario_nome,proprietario_cpf,proprietario_email,proprietario_telefone)
        = (p.apelido,p.tipo,p.logradouro,p.numero,p.complemento,p.bairro,p.cidade,p.uf,p.cep,
          p.quartos,p.banheiros,p.vagas,p.area_m2,p.proprietario_nome,p.proprietario_cpf,p.proprietario_email,p.proprietario_telefone)
        WHERE id=p.id;
    ELSE
      IF (p_materialize->'property'->>'id') IS NOT NULL THEN
        RAISE EXCEPTION 'Imóvel não encontrado.' USING ERRCODE='22023';
      END IF;
      p.created_by:=p_actor; p.created_at:=now(); p.updated_at:=now(); p.brand:=d.brand;
      INSERT INTO public.rental_properties SELECT (p).*;
    END IF;
    IF EXISTS (SELECT 1 FROM public.rental_contracts WHERE property_id=p.id AND status IN ('ativo','pendente_assinatura')) THEN
      RAISE EXCEPTION 'Este imóvel já possui um contrato ativo ou pendente.' USING ERRCODE='23505';
    END IF;

    c := jsonb_populate_record(NULL::public.rental_contracts, p_materialize->'contract');
    IF for_inspection THEN c.status:='pendente_assinatura'; END IF;
    c.id:=p_id; c.created_by:=p_actor; c.property_id:=p.id; c.brand:=d.brand;
    c.created_at:=now(); c.updated_at:=now();
    c.tenant_id:=NULL; c.guarantor_id:=NULL;
    -- Primary pointers are needed before the join rows can use the rental FK.
    FOR entry IN SELECT value FROM jsonb_array_elements(p_materialize->'tenants') LOOP
      IF jsonb_typeof(entry) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Dados do aluguel incompletos. Salve o rascunho novamente.' USING ERRCODE='22023';
      END IF;
      t := jsonb_populate_record(NULL::public.rental_tenants, entry);
      IF t.id IS NOT NULL THEN
        UPDATE public.rental_tenants SET (nome,cpf_cnpj,telefone,email,data_nascimento,endereco,profissao,renda_aproximada,observacoes)
          = (t.nome,t.cpf_cnpj,t.telefone,t.email,t.data_nascimento,t.endereco,t.profissao,t.renda_aproximada,t.observacoes)
          WHERE id=t.id AND (created_by=p_actor OR public.has_role(p_actor,'admin'));
        IF NOT FOUND THEN RAISE EXCEPTION 'Locatário sem acesso.' USING ERRCODE='42501'; END IF;
      ELSE
        t.id:=gen_random_uuid(); t.created_by:=p_actor; t.created_at:=now(); t.updated_at:=now();
        INSERT INTO public.rental_tenants SELECT (t).*;
      END IF;
      p_materialize := jsonb_set(p_materialize, '{tenant_ids}', coalesce(p_materialize->'tenant_ids','[]'::jsonb) || to_jsonb(t.id));
      c.tenant_id:=coalesce(c.tenant_id,t.id);
    END LOOP;
    FOR entry IN SELECT value FROM jsonb_array_elements(p_materialize->'guarantees') LOOP
      g := jsonb_populate_record(NULL::public.rental_guarantors, nullif(entry->'person','null'::jsonb));
      IF entry->>'tipo'='fiador' THEN
        IF jsonb_typeof(entry->'person') IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'Informe o fiador.' USING ERRCODE='22023';
        END IF;
        IF g.id IS NOT NULL THEN
          UPDATE public.rental_guarantors SET (nome,cpf_cnpj,telefone,email,endereco,profissao,vinculo,observacoes)
            = (g.nome,g.cpf_cnpj,g.telefone,g.email,g.endereco,g.profissao,g.vinculo,g.observacoes)
            WHERE id=g.id AND (created_by=p_actor OR public.has_role(p_actor,'admin'));
          IF NOT FOUND THEN RAISE EXCEPTION 'Fiador sem acesso.' USING ERRCODE='42501'; END IF;
        ELSE
          g.id:=gen_random_uuid(); g.created_by:=p_actor; g.created_at:=now(); g.updated_at:=now();
          INSERT INTO public.rental_guarantors SELECT (g).*;
        END IF;
      END IF;
      IF NOT (p_materialize ? 'guarantor_ids') THEN c.guarantor_id:=g.id; END IF;
      p_materialize := jsonb_set(p_materialize, '{guarantor_ids}',
        coalesce(p_materialize->'guarantor_ids','[]'::jsonb) || jsonb_build_array(g.id));
    END LOOP;
    INSERT INTO public.rental_contracts SELECT (c).*;
    INSERT INTO public.rental_contract_tenants(contract_id,tenant_id,is_primary,position)
      SELECT p_id,tenant_id::uuid,ord=1,ord-1
      FROM jsonb_array_elements_text(p_materialize->'tenant_ids') WITH ORDINALITY tenants(tenant_id,ord);
    INSERT INTO public.rental_contract_guarantors(contract_id,guarantor_id,tipo,valor_caucao,
      seguro_seguradora,seguro_apolice,seguro_valor_mensal,conjuge,is_primary,position)
      SELECT p_id,(p_materialize->'guarantor_ids'->>(ord::integer-1))::uuid,(v->>'tipo')::public.rental_guarantee_type,
        (v->>'valor_caucao')::numeric,v->>'seguro_seguradora',v->>'seguro_apolice',
        (v->>'seguro_valor_mensal')::numeric,nullif(v->'conjuge','null'::jsonb),ord=1,ord-1
      FROM jsonb_array_elements(p_materialize->'guarantees') WITH ORDINALITY guarantees(v,ord);
    rev:=public.rental_contract_data_revision(p_id);
    INSERT INTO public.rental_contract_documents(id,contract_id,file_path,file_name,mime_type,size_bytes,
      category,uploaded_by,created_at,origin,source_revision)
      SELECT id,p_id,file_path,file_name,mime_type,size_bytes,category,p_actor,created_at,origin,
        CASE WHEN origin='gerado' THEN CASE WHEN draft_revision=d.revision THEN rev
          ELSE 'draft:' || draft_revision::text END END
      FROM public.rental_workspace_files WHERE draft_id=p_id;
    DELETE FROM public.rental_workspace_drafts WHERE id=p_id;
  ELSE
    IF NOT public.rental_workflow_actor_allowed(p_actor,c.brand::text,c.created_by) THEN
      RAISE EXCEPTION 'Aluguel sem acesso.' USING ERRCODE='42501';
    END IF;
    rev:=public.rental_contract_data_revision(p_id);
  END IF;

  IF for_inspection THEN
    RETURN jsonb_build_object('contractId',p_id,'reviewedAt',NULL);
  END IF;
  SELECT * INTO doc FROM public.rental_contract_documents WHERE id=p_document AND contract_id=p_id FOR UPDATE;
  IF NOT FOUND OR doc.category<>'contrato_aluguel' THEN
    RAISE EXCEPTION 'Documento do contrato não encontrado.' USING ERRCODE='22023';
  END IF;
  IF p_reviewed THEN
    -- A response lost after commit may be retried with the old draft revision.
    IF doc.reviewed_at IS NOT NULL AND doc.review_revision=rev THEN
      RETURN jsonb_build_object('id',doc.id,'contractId',p_id,'reviewedAt',doc.reviewed_at);
    END IF;
    IF (d.id IS NULL AND p_revision IS DISTINCT FROM rev)
      OR (doc.origin='gerado' AND doc.source_revision IS DISTINCT FROM rev) THEN
      RAISE EXCEPTION 'O aluguel mudou. Gere a versão atual antes de conferir.' USING ERRCODE='40001';
    END IF;
    IF doc.drive_file_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM storage.objects WHERE bucket_id='rental-documents' AND name=doc.file_path
    ) THEN RAISE EXCEPTION 'Arquivo indisponível no armazenamento.' USING ERRCODE='22023'; END IF;
  END IF;
  UPDATE public.rental_contract_documents SET
    reviewed_at=CASE WHEN p_reviewed THEN now() END,
    reviewed_by=CASE WHEN p_reviewed THEN p_actor END,
    review_revision=CASE WHEN p_reviewed THEN rev END
    WHERE id=p_document RETURNING * INTO doc;
  RETURN jsonb_build_object('id',doc.id,'contractId',p_id,'reviewedAt',doc.reviewed_at);
END $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.rental_inspection_link_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.rental_contracts; entry_id uuid;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF (NEW.rental_contract_id, NEW.rental_kind, NEW.rental_property_id, NEW.entry_inspection_id)
      IS DISTINCT FROM (OLD.rental_contract_id, OLD.rental_kind, OLD.rental_property_id, OLD.entry_inspection_id)
      OR (OLD.rental_contract_id IS NOT NULL AND
        (NEW.kind,NEW.agency,NEW.property_id) IS DISTINCT FROM (OLD.kind,OLD.agency,OLD.property_id)) THEN
      RAISE EXCEPTION 'O vínculo da vistoria é definido na criação.' USING ERRCODE='22023';
    END IF;
    IF OLD.rental_contract_id IS NOT NULL AND OLD.status='concluida'
      AND EXISTS (SELECT 1 FROM public.inspection_documents d WHERE d.inspection_id=OLD.id
        AND d.version=OLD.current_version AND d.origin='externo') THEN
      RAISE EXCEPTION 'Termo externo conferido. Preserve o original e procure a administração para corrigir o vínculo.' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.rental_contract_id IS NULL THEN
    IF num_nonnulls(NEW.rental_kind,NEW.rental_property_id,NEW.entry_inspection_id)<>0 THEN
      RAISE EXCEPTION 'Informe o aluguel da vistoria.' USING ERRCODE='22023';
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO c FROM public.rental_contracts WHERE id=NEW.rental_contract_id FOR UPDATE;
  IF NOT FOUND OR NOT public.rental_workflow_actor_allowed(NEW.created_by,c.brand::text,c.created_by)
    OR (auth.uid() IS NOT NULL AND NEW.created_by IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Aluguel sem acesso.' USING ERRCODE='42501';
  END IF;
  IF NEW.rental_property_id IS DISTINCT FROM c.property_id OR NEW.property_id IS NOT NULL
    OR NEW.rental_kind IS NULL OR NEW.kind<>NEW.rental_kind
    OR (c.brand::text<>'ambas' AND NEW.agency<>c.brand::text)
    OR (NOT public.has_role(NEW.created_by,'admin') AND NOT public.has_notification_agency_access(NEW.created_by,NEW.agency)) THEN
    RAISE EXCEPTION 'Vistoria incompatível com o imóvel ou a imobiliária do aluguel.' USING ERRCODE='22023';
  END IF;
  IF NEW.rental_kind='entrada' THEN
    NEW.entry_inspection_id:=NULL;
  ELSE
    SELECT i.id INTO entry_id FROM public.inspections i
      WHERE i.rental_contract_id=c.id AND i.rental_kind='entrada'
        AND public.rental_inspection_term_is_current(i.id)
      FOR SHARE OF i;
    IF entry_id IS NULL THEN
      RAISE EXCEPTION 'Conclua a entrada com o termo registrado antes da saída.' USING ERRCODE='23514';
    END IF;
    NEW.entry_inspection_id:=entry_id;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.inspection_create(p_inspection jsonb, p_rooms jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid:=(p_inspection->>'id')::uuid; existing inspections; r jsonb; room_id uuid; pos integer:=0;
BEGIN
  SELECT * INTO existing FROM inspections WHERE id=v_id;
  IF FOUND THEN
    IF existing.property_id IS DISTINCT FROM (p_inspection->>'property_id')::uuid
       OR existing.rental_property_id IS DISTINCT FROM (p_inspection->>'rental_property_id')::uuid THEN RAISE EXCEPTION 'O rascunho pertence a outro imóvel' USING ERRCODE='22023'; END IF;
    IF existing.rental_contract_id IS DISTINCT FROM (p_inspection->>'rental_contract_id')::uuid THEN RAISE EXCEPTION 'O rascunho pertence a outro contrato' USING ERRCODE='22023'; END IF;
    RETURN jsonb_build_object('id',v_id,'reused',true);
  END IF;
  IF (p_inspection->>'rental_contract_id') IS NOT NULL AND (p_inspection->>'rental_kind') IS NULL THEN
    RAISE EXCEPTION 'Informe o tipo de vistoria do contrato' USING ERRCODE='22023';
  END IF;
  IF (p_inspection->>'rental_property_id') IS NOT NULL AND (p_inspection->>'rental_contract_id') IS NULL THEN
    RAISE EXCEPTION 'Imóvel de aluguel só em vistoria de contrato' USING ERRCODE='22023';
  END IF;
  INSERT INTO inspections(id,property_id,rental_property_id,agency,kind,responsible_id,responsible_name,created_by,inspected_at,participants,furnished,cleaning,keys,meters,property_snapshot,plan_confirmed,rental_contract_id,rental_kind,term_conditions)
    VALUES(v_id,(p_inspection->>'property_id')::uuid,(p_inspection->>'rental_property_id')::uuid,p_inspection->>'agency',p_inspection->>'kind',(p_inspection->>'responsible_id')::uuid,p_inspection->>'responsible_name',auth.uid(),(p_inspection->>'inspected_at')::timestamptz,p_inspection->'participants',p_inspection->>'furnished',p_inspection->>'cleaning',p_inspection->'keys',p_inspection->'meters',p_inspection->'property_snapshot',(p_inspection->>'plan_confirmed')::boolean,(p_inspection->>'rental_contract_id')::uuid,p_inspection->>'rental_kind',coalesce(p_inspection->'term_conditions','{}'::jsonb));
  FOR r IN SELECT value FROM jsonb_array_elements(p_rooms) LOOP
    INSERT INTO inspection_rooms(inspection_id,name,kind,position) VALUES(v_id,r->>'name',r->>'kind',pos) RETURNING id INTO room_id;
    INSERT INTO inspection_items(inspection_id,room_id,name,category,position)
      SELECT v_id,room_id,it->>'name',it->>'category',ord-1 FROM jsonb_array_elements(r->'items') WITH ORDINALITY x(it,ord);
    pos:=pos+1;
  END LOOP;
  UPDATE inspections SET plan_confirmed=(p_inspection->>'plan_confirmed')::boolean WHERE id=v_id;
  INSERT INTO inspection_events(inspection_id,event,details,actor_id) VALUES(v_id,'criada',jsonb_build_object('rooms',pos),auth.uid());
  RETURN jsonb_build_object('id',v_id,'reused',false);
EXCEPTION WHEN unique_violation THEN
  SELECT * INTO existing FROM inspections WHERE id=v_id;
  IF NOT FOUND OR existing.property_id IS DISTINCT FROM (p_inspection->>'property_id')::uuid
     OR existing.rental_property_id IS DISTINCT FROM (p_inspection->>'rental_property_id')::uuid THEN RAISE; END IF;
  RETURN jsonb_build_object('id',v_id,'reused',true);
END $function$;