DO $verify$
DECLARE
  name text;
  relation regclass;
  routine regprocedure;
  body jsonb;
  projected text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.properties'::regclass AND attname = 'registration_ad'
      AND atttypid = 'boolean'::regtype AND attnotnull AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'properties.registration_ad ausente ou incompatível';
  END IF;

  FOREACH name IN ARRAY ARRAY['property_registration_ads', 'property_ad_ai_limits'] LOOP
    relation := to_regclass(format('public.%I', name));
    IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = relation AND relrowsecurity) OR
       (SELECT count(*) FROM pg_policies
        WHERE schemaname = 'public' AND tablename = name AND permissive = 'RESTRICTIVE'
          AND policyname IN ('meta_reviewer_block', 'atendimentos_viewer_block')) <> 2 THEN
      RAISE EXCEPTION 'Tabela privada ausente ou desprotegida: %', name;
    END IF;
    IF has_table_privilege('anon', relation, 'SELECT,INSERT,UPDATE,DELETE')
       OR has_table_privilege('authenticated', relation, 'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'Privilégio de tabela fora do servidor: %', name;
    END IF;
  END LOOP;

  FOREACH name IN ARRAY ARRAY[
    'public.property_registration_ad_preview(jsonb)',
    'public.property_registration_ad_save(uuid,uuid,integer,integer,jsonb,jsonb,jsonb,jsonb)',
    'public.property_registration_ad_request(uuid,uuid,integer,uuid,text)',
    'public.property_registration_ad_complete(uuid,uuid,integer,uuid)',
    'public.property_registration_ad_imobi_text(uuid,text,integer)',
    'public.property_registration_ad_imobi_retry(uuid,uuid,text,integer)',
    'public.property_ad_ai_claim(uuid)'
  ] LOOP
    routine := to_regprocedure(name);
    IF routine IS NULL OR NOT has_function_privilege('service_role', routine, 'EXECUTE')
       OR has_function_privilege('anon', routine, 'EXECUTE')
       OR has_function_privilege('authenticated', routine, 'EXECUTE') THEN
      RAISE EXCEPTION 'RPC ausente ou com privilégios incorretos: %', name;
    END IF;
  END LOOP;

  body := public.property_registration_ad_preview(jsonb_build_object(
    'descricao_imovel', E'Apartamento na Rua Privada do Cadastro, 1791.\n\nAgende uma visita com a nossa equipe.\n\nValor sob consulta\n\nConfirme os dados.',
    'logradouro', 'Rua Privada do Cadastro', 'numero', '1791', 'exibir_endereco_site', 'nao'
  ));
  FOREACH name IN ARRAY ARRAY['cordial', 'morar'] LOOP
    relation := to_regclass(format('public.%I', name || '_site_eligible'));
    IF relation IS NULL OR strpos(pg_get_viewdef(relation), 'property_ad_description') = 0 THEN
      RAISE EXCEPTION 'Projeção de anúncio ausente na view da marca %', name;
    END IF;
    projected := body->name->>'description';
    IF projected IS NULL OR strpos(projected, initcap(name) || ' Imóveis') = 0
       OR strpos(projected, 'Rua Privada') > 0 OR strpos(projected, '1791') > 0
       OR strpos(projected, 'Valor sob consulta') = 0 OR strpos(projected, 'Confirme os dados') = 0 THEN
      RAISE EXCEPTION 'Prévia da marca % falhou na proteção do endereço ou na assinatura', name;
    END IF;
  END LOOP;
END
$verify$;