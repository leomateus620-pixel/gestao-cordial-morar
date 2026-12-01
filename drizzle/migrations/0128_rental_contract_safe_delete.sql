-- CG-11: safe deletion of a rental folder (contract) with fiscal/financial blocks.
CREATE OR REPLACE FUNCTION public.rental_contract_deletion_impact(p_contract uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.rental_contracts;
  v_admin boolean;
  v_allowed boolean;
  v_blocks text[] := ARRAY[]::text[];
  v_open int; v_signed int; v_docs int; v_emis int;
BEGIN
  SELECT * INTO c FROM public.rental_contracts WHERE id = p_contract;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;
  v_admin := public.has_role(p_actor, 'admin'::public.app_role);
  v_allowed := NOT public.has_role(p_actor, 'meta_reviewer'::public.app_role)
    AND NOT public.has_role(p_actor, 'atendimentos_viewer'::public.app_role)
    AND (v_admin OR (c.created_by = p_actor AND (
      (NOT public.has_role(p_actor, 'secretaria'::public.app_role) AND NOT public.has_role(p_actor, 'corretor'::public.app_role))
      OR public.has_notification_agency_access(p_actor, c.brand::text))));
  IF EXISTS (SELECT 1 FROM public.rental_boletos WHERE contract_id = p_contract) THEN v_blocks := array_append(v_blocks, 'boleto'); END IF;
  IF EXISTS (SELECT 1 FROM public.rental_nfse_emissions WHERE contract_id = p_contract)
     OR EXISTS (SELECT 1 FROM public.rental_nfse_service_references WHERE contract_id = p_contract)
     OR EXISTS (SELECT 1 FROM public.rental_emissions WHERE contract_id = p_contract AND (tipo::text = 'nfse' OR nfse_emission_id IS NOT NULL))
    THEN v_blocks := array_append(v_blocks, 'nfse'); END IF;
  IF EXISTS (SELECT 1 FROM public.rental_contract_documents WHERE contract_id = p_contract AND category = 'nota_fiscal') THEN v_blocks := array_append(v_blocks, 'nota_fiscal'); END IF;
  IF EXISTS (SELECT 1 FROM public.rental_payouts WHERE contract_id = p_contract) THEN v_blocks := array_append(v_blocks, 'repasse'); END IF;
  IF EXISTS (SELECT 1 FROM public.rental_emissions WHERE contract_id = p_contract AND tipo::text = 'boleto') AND NOT ('boleto' = ANY(v_blocks)) THEN v_blocks := array_append(v_blocks, 'boleto'); END IF;

  SELECT count(*) FILTER (WHERE NOT (i.status = 'concluida' OR EXISTS (SELECT 1 FROM public.inspection_documents d WHERE d.inspection_id = i.id))),
         count(*) FILTER (WHERE i.status = 'concluida' OR EXISTS (SELECT 1 FROM public.inspection_documents d WHERE d.inspection_id = i.id))
    INTO v_open, v_signed
    FROM public.inspections i WHERE i.rental_contract_id = p_contract;
  IF v_signed > 0 AND NOT v_admin THEN v_blocks := array_append(v_blocks, 'vistoria_registrada'); END IF;
  SELECT count(*) INTO v_docs FROM public.rental_contract_documents WHERE contract_id = p_contract;
  SELECT count(*) INTO v_emis FROM public.rental_emissions WHERE contract_id = p_contract;

  RETURN jsonb_build_object(
    'found', true, 'allowed', v_allowed, 'is_admin', v_admin, 'blocks', to_jsonb(v_blocks),
    'documents', v_docs, 'emissions', v_emis, 'open_inspections', v_open, 'signed_inspections', v_signed);
END $$;

CREATE OR REPLACE FUNCTION public.rental_contract_delete_cascade(p_contract uuid, p_actor uuid, p_allow_signed_inspection boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.rental_contracts;
  v_impact jsonb;
  v_insp uuid[];
  v_tenants uuid[];
  v_storage jsonb;
  v_drive jsonb;
  v_rows int;
  v_prop_removed boolean := false;
  v_tenants_removed int := 0;
BEGIN
  SELECT * INTO c FROM public.rental_contracts WHERE id = p_contract FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'rental_delete:not_found' USING ERRCODE = 'P0002'; END IF;
  v_impact := public.rental_contract_deletion_impact(p_contract, p_actor);
  IF NOT (v_impact->>'allowed')::boolean THEN RAISE EXCEPTION 'rental_delete:forbidden' USING ERRCODE = '42501'; END IF;
  IF jsonb_array_length(v_impact->'blocks') > 0 THEN
    RAISE EXCEPTION 'rental_delete:blocked:%', (SELECT string_agg(x, ',') FROM jsonb_array_elements_text(v_impact->'blocks') x) USING ERRCODE = 'P0001';
  END IF;
  IF (v_impact->>'signed_inspections')::int > 0 AND NOT p_allow_signed_inspection THEN
    RAISE EXCEPTION 'rental_delete:confirm_signed' USING ERRCODE = 'P0001';
  END IF;

  SELECT coalesce(array_agg(id), ARRAY[]::uuid[]) INTO v_insp FROM public.inspections WHERE rental_contract_id = p_contract;
  SELECT coalesce(array_agg(DISTINCT t), ARRAY[]::uuid[]) INTO v_tenants FROM (
    SELECT c.tenant_id t UNION SELECT tenant_id FROM public.rental_contract_tenants WHERE contract_id = p_contract) s WHERE t IS NOT NULL;

  SELECT jsonb_build_object(
    'rental-documents', coalesce((SELECT jsonb_agg(p) FROM (
        SELECT file_path p FROM public.rental_contract_documents WHERE contract_id = p_contract AND file_path IS NOT NULL
        UNION SELECT file_path FROM public.rental_emissions WHERE contract_id = p_contract AND file_path IS NOT NULL) s), '[]'::jsonb),
    'inspection-media', coalesce((SELECT jsonb_agg(p) FROM (
        SELECT storage_path p FROM public.inspection_media WHERE inspection_id = ANY(v_insp) AND storage_path IS NOT NULL
        UNION SELECT audio_path FROM public.inspection_notes WHERE inspection_id = ANY(v_insp) AND audio_path IS NOT NULL
        UNION SELECT storage_path FROM public.inspection_documents WHERE inspection_id = ANY(v_insp) AND storage_path IS NOT NULL) s), '[]'::jsonb))
    INTO v_storage;
  SELECT jsonb_build_object(
    'files', coalesce((SELECT jsonb_agg(drive_file_id) FROM public.rental_contract_documents WHERE contract_id = p_contract AND drive_file_id IS NOT NULL), '[]'::jsonb),
    'folders', coalesce((SELECT jsonb_agg(folder_id) FROM public.rental_drive_folders WHERE contract_id = p_contract AND folder_id IS NOT NULL), '[]'::jsonb))
    INTO v_drive;

  -- Inspections: exit ones first (self reference), documents explicitly (RESTRICT), children cascade.
  DELETE FROM public.inspection_documents WHERE inspection_id = ANY(v_insp);
  DELETE FROM public.inspections WHERE id = ANY(v_insp) AND entry_inspection_id IS NOT NULL;
  DELETE FROM public.inspections WHERE id = ANY(v_insp);
  DELETE FROM public.rental_contract_documents WHERE contract_id = p_contract;
  DELETE FROM public.rental_contracts WHERE id = p_contract;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN RAISE EXCEPTION 'rental_delete:not_found' USING ERRCODE = 'P0002'; END IF;

  IF c.property_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.rental_contracts WHERE property_id = c.property_id)
     AND NOT EXISTS (SELECT 1 FROM public.inspections WHERE rental_property_id = c.property_id) THEN
    DELETE FROM public.rental_properties WHERE id = c.property_id;
    v_prop_removed := FOUND;
  END IF;
  DELETE FROM public.rental_tenants t WHERE t.id = ANY(v_tenants)
    AND NOT EXISTS (SELECT 1 FROM public.rental_contracts WHERE tenant_id = t.id)
    AND NOT EXISTS (SELECT 1 FROM public.rental_contract_tenants WHERE tenant_id = t.id);
  GET DIAGNOSTICS v_tenants_removed = ROW_COUNT;

  INSERT INTO public.rental_drive_audit_log(contract_id, user_id, action, result, destination)
  VALUES (NULL, p_actor, 'contract_delete', 'ok', jsonb_build_object(
    'contract_id', p_contract, 'documents', v_impact->'documents', 'emissions', v_impact->'emissions',
    'inspections', cardinality(v_insp), 'property_removed', v_prop_removed, 'tenants_removed', v_tenants_removed)::text);

  RETURN jsonb_build_object('deleted', true, 'storage', v_storage, 'drive', v_drive,
    'inspections', cardinality(v_insp), 'documents', v_impact->'documents', 'emissions', v_impact->'emissions',
    'property_removed', v_prop_removed, 'tenants_removed', v_tenants_removed);
END $$;

REVOKE EXECUTE ON FUNCTION public.rental_contract_deletion_impact(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rental_contract_delete_cascade(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rental_contract_deletion_impact(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.rental_contract_delete_cascade(uuid, uuid, boolean) TO service_role;
