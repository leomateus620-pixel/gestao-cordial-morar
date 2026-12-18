-- Convite por marca no modelo oficial da descrição (Cordial e Morar).
-- O texto canônico novo traz "📲 Entre em contato com a nossa equipe e agende sua visita.";
-- cada site mostra "📲 Entre em contato com a equipe da <marca> e agende sua visita.".
-- A troca antiga continua valendo para os anúncios já aprovados. Nenhum dado é alterado.

CREATE TEMP TABLE _ad_description_before ON COMMIT DROP AS
SELECT p.id,
  md5(coalesce(public.property_ad_description(p, 'cordial'), '')) AS cordial,
  md5(coalesce(public.property_ad_description(p, 'morar'), '')) AS morar
FROM public.properties p
WHERE p.registration_ad;

CREATE OR REPLACE FUNCTION public.property_ad_description(p public.properties, _brand text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE _brand
    WHEN 'cordial' THEN public.cordial_site_strip_hidden_address(p, copy)
    WHEN 'morar' THEN public.morar_site_strip_hidden_address(p, copy)
  END
  FROM (SELECT CASE WHEN p.registration_ad THEN regexp_replace(
    replace(p.descricao_imovel,
      E'\n\nAgende uma visita com a nossa equipe.\n\n',
      CASE _brand
        WHEN 'cordial' THEN E'\n\nEntre em contato com a Cordial Imóveis e agende sua visita.\n\n'
        WHEN 'morar' THEN E'\n\nEntre em contato com a Morar Imóveis e agende sua visita.\n\n'
      END),
    E'(^|\n\n)📲 Entre em contato com a nossa equipe e agende sua visita\\.(\n\n|$)',
    E'\\1📲 Entre em contato com a equipe da ' || CASE _brand
        WHEN 'cordial' THEN 'Cordial Imóveis'
        WHEN 'morar' THEN 'Morar Imóveis'
      END || E' e agende sua visita.\\2')
    ELSE p.descricao_imovel END AS copy) prose
$function$;

DO $verify$
DECLARE
  changed integer;
  sample public.properties;
  neutral constant text := '📲 Entre em contato com a nossa equipe e agende sua visita.';
  body text;
BEGIN
  -- Os anúncios já aprovados saem exatamente como antes.
  SELECT count(*) INTO changed
  FROM public.properties p JOIN _ad_description_before b ON b.id = p.id
  WHERE b.cordial <> md5(coalesce(public.property_ad_description(p, 'cordial'), ''))
     OR b.morar <> md5(coalesce(public.property_ad_description(p, 'morar'), ''));
  IF changed <> 0 THEN
    RAISE EXCEPTION 'property_ad_description mudou % anúncio(s) existente(s)', changed;
  END IF;

  body := E'✨ Frase\n\n' || neutral || E'\n\n💰 Valor sob consulta';
  sample := jsonb_populate_record(NULL::public.properties,
    jsonb_build_object('registration_ad', true, 'descricao_imovel', body, 'exibir_endereco_site', 'sim'));
  IF public.property_ad_description(sample, 'cordial')
       <> E'✨ Frase\n\n📲 Entre em contato com a equipe da Cordial Imóveis e agende sua visita.\n\n💰 Valor sob consulta'
     OR public.property_ad_description(sample, 'morar')
       <> E'✨ Frase\n\n📲 Entre em contato com a equipe da Morar Imóveis e agende sua visita.\n\n💰 Valor sob consulta' THEN
    RAISE EXCEPTION 'convite novo não foi personalizado por marca';
  END IF;

  -- Convite no fim do texto (valor e aviso já escritos pelo corretor).
  sample.descricao_imovel := E'Texto\n\n' || neutral;
  IF public.property_ad_description(sample, 'morar')
       <> E'Texto\n\n📲 Entre em contato com a equipe da Morar Imóveis e agende sua visita.' THEN
    RAISE EXCEPTION 'convite no fim do texto não foi personalizado';
  END IF;

  -- Convite antigo continua personalizado; texto sem anúncio do cadastro fica intacto.
  sample.descricao_imovel := E'Casa\n\nAgende uma visita com a nossa equipe.\n\nR$ 1,00';
  IF public.property_ad_description(sample, 'cordial')
       <> E'Casa\n\nEntre em contato com a Cordial Imóveis e agende sua visita.\n\nR$ 1,00' THEN
    RAISE EXCEPTION 'convite antigo deixou de ser personalizado';
  END IF;
  sample.registration_ad := false;
  sample.descricao_imovel := body;
  IF public.property_ad_description(sample, 'cordial') <> body THEN
    RAISE EXCEPTION 'descrição fora do anúncio do cadastro foi alterada';
  END IF;

  IF has_function_privilege('anon', 'public.property_ad_description(public.properties,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.property_ad_description(public.properties,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.property_ad_description(public.properties,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'privilégios de property_ad_description mudaram';
  END IF;
END
$verify$;
