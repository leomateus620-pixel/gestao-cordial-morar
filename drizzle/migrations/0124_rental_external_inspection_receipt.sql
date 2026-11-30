ALTER TABLE public.inspection_documents
  ALTER COLUMN snapshot DROP NOT NULL,
  ADD COLUMN origin text NOT NULL DEFAULT 'gerado',
  ADD COLUMN external_file_name text,
  ADD COLUMN external_inspected_on date,
  ADD COLUMN external_object_id uuid REFERENCES storage.objects(id) ON DELETE RESTRICT,
  ADD COLUMN external_source_id uuid REFERENCES public.rental_contract_documents(id) ON DELETE RESTRICT,
  ADD CONSTRAINT inspection_document_provenance CHECK (
    (origin='gerado' AND snapshot IS NOT NULL AND external_file_name IS NULL
      AND external_inspected_on IS NULL AND external_source_id IS NULL AND external_object_id IS NULL)
    OR (origin='externo' AND snapshot IS NULL AND length(btrim(external_file_name)) BETWEEN 1 AND 180
      AND external_file_name IS NOT NULL AND external_object_id IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$')
  );
CREATE INDEX inspection_external_object_idx ON public.inspection_documents(external_object_id)
  WHERE external_object_id IS NOT NULL;
CREATE INDEX inspection_external_source_idx ON public.inspection_documents(external_source_id)
  WHERE external_source_id IS NOT NULL;
--> statement-breakpoint
-- Rental storage edits cannot change a reviewed original. Keep the existing
-- rental-document SELECT boundary and cover only this namespace/linked objects.
CREATE FUNCTION public.rental_external_term_object_protected(p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT split_part(p_path,'/',2)='vistorias-externas' OR EXISTS (
    SELECT 1 FROM public.inspection_documents WHERE origin='externo' AND storage_path=p_path
  )
$$;
REVOKE ALL ON FUNCTION public.rental_external_term_object_protected(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rental_external_term_object_protected(text) TO authenticated;
CREATE FUNCTION public.rental_external_term_visible(p_inspection uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.inspection_can_access(p_inspection) AND EXISTS (
    SELECT 1 FROM public.inspections i WHERE i.id=p_inspection
      AND (public.has_role(auth.uid(),'admin') OR public.has_notification_agency_access(auth.uid(),i.agency))
  )
$$;
REVOKE ALL ON FUNCTION public.rental_external_term_visible(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rental_external_term_visible(uuid) TO authenticated;
CREATE POLICY rental_external_term_document_scope ON public.inspection_documents AS RESTRICTIVE
  FOR SELECT TO authenticated USING (origin<>'externo' OR public.rental_external_term_visible(inspection_id));

CREATE FUNCTION public.rental_external_term_object_visible(p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.inspection_documents d WHERE d.origin='externo' AND d.storage_path=p_path
      AND public.rental_external_term_visible(d.inspection_id)
  )
$$;
REVOKE ALL ON FUNCTION public.rental_external_term_object_visible(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rental_external_term_object_visible(text) TO authenticated;
CREATE POLICY rental_external_term_storage_scope ON storage.objects AS RESTRICTIVE
  FOR SELECT TO authenticated USING (bucket_id<>'rental-documents'
    OR split_part(name,'/',2)<>'vistorias-externas' OR public.rental_external_term_object_visible(name));

CREATE POLICY rental_external_term_no_direct_insert ON storage.objects AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (bucket_id<>'rental-documents' OR split_part(name,'/',2)<>'vistorias-externas');
CREATE POLICY rental_external_term_no_direct_update ON storage.objects AS RESTRICTIVE
  FOR UPDATE TO authenticated USING (bucket_id<>'rental-documents' OR NOT public.rental_external_term_object_protected(name))
  WITH CHECK (bucket_id<>'rental-documents' OR NOT public.rental_external_term_object_protected(name));
CREATE POLICY rental_external_term_no_direct_delete ON storage.objects AS RESTRICTIVE
  FOR DELETE TO authenticated USING (bucket_id<>'rental-documents' OR NOT public.rental_external_term_object_protected(name));
--> statement-breakpoint
CREATE FUNCTION public.rental_inspection_term_is_current(p_inspection uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.inspections i JOIN public.inspection_documents d
      ON d.inspection_id=i.id AND d.version=i.current_version
    WHERE i.id=p_inspection AND i.status='concluida'
      AND (d.origin='gerado' OR (d.origin='externo' AND EXISTS (
        SELECT 1 FROM storage.objects o WHERE o.id=d.external_object_id AND o.bucket_id='rental-documents' AND o.name=d.storage_path
      )))
  )
$$;
REVOKE ALL ON FUNCTION public.rental_inspection_term_is_current(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.rental_contract_has_reviewed_pdf(p_contract uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rental_contract_documents d WHERE d.contract_id=p_contract
      AND d.category='contrato_aluguel' AND d.reviewed_at IS NOT NULL
      AND d.review_revision=public.rental_contract_data_revision(p_contract)
      AND (d.drive_file_id IS NOT NULL OR EXISTS (
        SELECT 1 FROM storage.objects o WHERE o.bucket_id='rental-documents' AND o.name=d.file_path
      ))
  )
$$;
REVOKE ALL ON FUNCTION public.rental_contract_has_reviewed_pdf(uuid) FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
-- The existing link guard also covers external versions. Keep native entry/exit
-- creation and its identity checks in the same guard.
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
    IF NOT public.rental_contract_has_reviewed_pdf(c.id) THEN RAISE EXCEPTION 'Confirme e salve o contrato antes de iniciar a vistoria.' USING ERRCODE='23514'; END IF;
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
CREATE FUNCTION public.rental_confirm_external_inspection(
  p_actor uuid,p_contract uuid,p_kind text,p_agency text,
  p_expected_id uuid,p_expected_revision integer,p_contract_revision text,
  p_source uuid,p_path text,p_name text,p_size integer,p_sha text,p_inspected_on date
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  c public.rental_contracts;
  i public.inspections;
  original public.rental_contract_documents;
  prior public.inspection_documents;
  v_version integer;
  object_id uuid;
BEGIN
  SELECT * INTO c FROM public.rental_contracts WHERE id=p_contract FOR UPDATE;
  IF NOT FOUND OR NOT public.rental_workflow_actor_allowed(p_actor,c.brand::text,c.created_by)
    OR p_agency IS NULL OR p_agency NOT IN ('cordial','morar')
    OR (c.brand::text<>'ambas' AND c.brand::text<>p_agency)
    OR (c.brand::text='ambas' AND c.template_options->>'modelBrand' IN ('cordial','morar')
      AND c.template_options->>'modelBrand'<>p_agency)
    OR (NOT public.has_role(p_actor,'admin') AND NOT public.has_notification_agency_access(p_actor,p_agency::text)) THEN
    RAISE EXCEPTION 'Aluguel ou imobiliária sem acesso.' USING ERRCODE='42501';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('entrada','saida') OR p_sha IS NULL OR p_sha !~ '^[0-9a-f]{64}$'
    OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 5242880 OR p_name IS NULL
    OR length(btrim(p_name)) NOT BETWEEN 1 AND 180 OR p_path IS NULL
    OR split_part(p_path,'/',1)<>p_contract::text OR strpos(p_path,'..')>0 THEN
    RAISE EXCEPTION 'Dados do PDF inválidos.' USING ERRCODE='22023';
  END IF;
  SELECT * INTO i FROM public.inspections
    WHERE rental_contract_id=c.id AND rental_kind=p_kind FOR UPDATE;
  IF i.id IS NOT NULL THEN
    IF i.agency<>p_agency OR NOT (public.has_role(p_actor,'admin') OR public.has_role(p_actor,'secretaria')
      OR p_actor IN (i.created_by,i.responsible_id)) THEN
      RAISE EXCEPTION 'Vistoria sem acesso.' USING ERRCODE='42501';
    END IF;
    SELECT * INTO prior FROM public.inspection_documents WHERE inspection_id=i.id AND version=i.current_version;
    IF prior.origin='externo' AND prior.sha256=p_sha AND prior.storage_path=p_path
      AND prior.external_inspected_on IS NOT DISTINCT FROM p_inspected_on
      AND public.rental_inspection_term_is_current(i.id) THEN
      RETURN jsonb_build_object('id',i.id,'version',i.current_version);
    END IF;
    IF i.status='concluida' OR i.current_version>0 THEN
      RAISE EXCEPTION 'Já existe um termo registrado. Abra a versão atual e procure a administração para corrigir o vínculo.' USING ERRCODE='23514';
    END IF;
    IF i.id IS DISTINCT FROM p_expected_id OR i.revision IS DISTINCT FROM p_expected_revision THEN
      RAISE EXCEPTION 'O rascunho mudou. Atualize a tela e confira de novo.' USING ERRCODE='40001';
    END IF;
  ELSIF p_expected_id IS NOT NULL THEN
    RAISE EXCEPTION 'A vistoria mudou. Atualize a tela e confira de novo.' USING ERRCODE='40001';
  END IF;
  IF p_contract_revision IS NULL OR public.rental_contract_data_revision(c.id) IS DISTINCT FROM p_contract_revision
    OR NOT public.rental_contract_has_reviewed_pdf(c.id) THEN
    RAISE EXCEPTION 'Salve e confira o contrato da revisão atual antes de anexar o termo.' USING ERRCODE='23514';
  END IF;
  IF p_kind='saida' THEN
    PERFORM 1 FROM public.inspections e WHERE e.rental_contract_id=c.id AND e.rental_kind='entrada'
      AND public.rental_inspection_term_is_current(e.id) FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Conclua a entrada com o termo registrado antes da saída.' USING ERRCODE='23514'; END IF;
  END IF;
  IF p_source IS NULL THEN
    IF p_path <> c.id::text||'/vistorias-externas/'||p_kind||'-'||p_sha||'.pdf' THEN
      RAISE EXCEPTION 'Caminho do PDF inválido.' USING ERRCODE='22023';
    END IF;
  ELSE
    SELECT * INTO original FROM public.rental_contract_documents WHERE id=p_source FOR SHARE;
    IF NOT FOUND OR original.contract_id<>c.id OR original.category<>'termo_vistoria'
      OR original.file_path<>p_path THEN
      RAISE EXCEPTION 'Selecione um termo externo deste aluguel.' USING ERRCODE='22023';
    END IF;
  END IF;
  SELECT id INTO object_id FROM storage.objects WHERE bucket_id='rental-documents' AND name=p_path FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'O PDF não está disponível no armazenamento privado.' USING ERRCODE='23514'; END IF;
  IF i.id IS NULL THEN
    INSERT INTO public.inspections(rental_contract_id,rental_property_id,rental_kind,kind,agency,
      responsible_id,created_by,property_snapshot)
    SELECT c.id,c.property_id,p_kind,p_kind,p_agency,p_actor,p_actor,
      jsonb_build_object('endereco',concat_ws(', ',r.logradouro,r.numero,r.cidade),
        'cadastro',jsonb_build_object('tipo',r.tipo,'cidade',r.cidade))
    FROM public.rental_properties r WHERE r.id=c.property_id
    RETURNING * INTO i;
  END IF;
  v_version:=i.current_version+1;
  INSERT INTO public.inspection_documents(inspection_id,version,origin,storage_path,byte_size,sha256,
    external_file_name,external_inspected_on,external_source_id,external_object_id,created_by)
  VALUES(i.id,v_version,'externo',p_path,p_size,p_sha,p_name,p_inspected_on,p_source,object_id,p_actor);
  PERFORM set_config('inspection.finalizing','on',true);
  UPDATE public.inspections SET status='concluida',current_version=v_version,completed_at=now() WHERE id=i.id;
  PERFORM set_config('inspection.finalizing','off',true);
  INSERT INTO public.inspection_events(inspection_id,event,details,actor_id)
    VALUES(i.id,'termo_externo_conferido',jsonb_build_object('version',v_version,'source',p_source),p_actor);
  RETURN jsonb_build_object('id',i.id,'version',v_version);
END $$;
REVOKE ALL ON FUNCTION public.rental_confirm_external_inspection(uuid,uuid,text,text,uuid,integer,text,uuid,text,text,integer,text,date)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rental_confirm_external_inspection(uuid,uuid,text,text,uuid,integer,text,uuid,text,text,integer,text,date)
  TO service_role;
--> statement-breakpoint
-- Keep existing boleto and NF policies. Receipt writes pass through the
-- authenticated validation service, and retry is serialized per contract.
CREATE POLICY rental_receipt_server_insert ON public.rental_emissions AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (tipo<>'recibo');
CREATE POLICY rental_receipt_server_update ON public.rental_emissions AS RESTRICTIVE
  FOR UPDATE TO authenticated USING (tipo<>'recibo') WITH CHECK (tipo<>'recibo');
CREATE POLICY rental_receipt_server_delete ON public.rental_emissions AS RESTRICTIVE
  FOR DELETE TO authenticated USING (tipo<>'recibo');

CREATE FUNCTION public.rental_register_checked_receipt(
  p_actor uuid,p_contract uuid,p_competencia text,p_path text,p_name text,p_values jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.rental_contracts; existing public.rental_emissions; receipt_id uuid; brand text;
BEGIN
  SELECT * INTO c FROM public.rental_contracts WHERE id=p_contract FOR UPDATE;
  brand:=p_values->>'brand';
  IF NOT FOUND OR NOT public.rental_workflow_actor_allowed(p_actor,c.brand::text,c.created_by)
    OR brand IS NULL OR brand NOT IN ('cordial','morar')
    OR (c.brand::text<>'ambas' AND c.brand::text<>brand)
    OR (NOT public.has_role(p_actor,'admin') AND NOT public.has_notification_agency_access(p_actor,brand)) THEN
    RAISE EXCEPTION 'Aluguel ou imobiliária sem acesso para emitir o recibo.' USING ERRCODE='42501';
  END IF;
  IF p_competencia IS NULL OR p_competencia !~ '^\d{4}-(0[1-9]|1[0-2])$'
    OR (p_values->>'competencia') IS DISTINCT FROM p_competencia
    OR p_path IS NULL OR p_path !~ ('^'||p_contract::text||'/recibos/'||p_competencia||'-[0-9]+-[a-f0-9-]+\.pdf$') THEN
    RAISE EXCEPTION 'Arquivo ou competência inválida.' USING ERRCODE='22023';
  END IF;
  SELECT * INTO existing FROM public.rental_emissions
    WHERE contract_id=p_contract AND tipo='recibo' AND file_path=p_path ORDER BY created_at,id LIMIT 1;
  IF existing.id IS NOT NULL THEN
    IF existing.valores IS DISTINCT FROM p_values THEN
      RAISE EXCEPTION 'O PDF já foi registrado com outros valores.' USING ERRCODE='23514';
    END IF;
    RETURN jsonb_build_object('id',existing.id);
  END IF;
  IF (p_values->>'condominio')::numeric > 0 AND
    coalesce(p_values->>'condominioDestino','') NOT IN ('repassar','reter_boleto') THEN
    RAISE EXCEPTION 'Escolha o destino do condomínio.' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='rental-documents' AND name=p_path) THEN
    RAISE EXCEPTION 'PDF não encontrado.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.rental_emissions(contract_id,tipo,competencia,file_path,file_name,valores,created_by,provider)
    VALUES(p_contract,'recibo',p_competencia,p_path,p_name,p_values,p_actor,'gestao') RETURNING id INTO receipt_id;
  RETURN jsonb_build_object('id',receipt_id);
END $$;
REVOKE ALL ON FUNCTION public.rental_register_checked_receipt(uuid,uuid,text,text,text,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rental_register_checked_receipt(uuid,uuid,text,text,text,jsonb)
  TO service_role;
