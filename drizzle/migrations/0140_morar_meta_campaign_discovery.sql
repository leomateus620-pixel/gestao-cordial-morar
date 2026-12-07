CREATE OR REPLACE FUNCTION public.morar_meta_import_campaigns(
  p_connection uuid,
  p_account text,
  p_today date,
  p_campaigns jsonb
) RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_account uuid;
  v_campaign record;
  v_until date;
  v_count integer := 0;
BEGIN
  SELECT c.user_id, a.id INTO v_owner, v_account
  FROM public.ad_platform_connections c
  JOIN public.ad_accounts a ON a.connection_id = c.id
    AND a.platform = 'meta' AND a.external_account_id = p_account
  WHERE c.id = p_connection AND c.imobiliaria = 'morar'
    AND c.platform = 'meta' AND c.credential_mode = 'system_user'
    AND c.status = 'connected' AND regexp_replace(c.external_account_id, '^act_', '') = p_account
  FOR SHARE OF c;

  IF NOT FOUND OR p_today IS NULL THEN
    RAISE EXCEPTION 'Morar Meta account context mismatch';
  END IF;

  -- Keep dates current for campaigns that have no scheduled end in Meta.
  UPDATE public.marketing_campaigns m
  SET data_fim = greatest(m.data_inicio, coalesce(i.end_date, p_today))
  FROM jsonb_to_recordset(p_campaigns) AS i(id text, end_date date)
  WHERE m.imobiliaria = 'morar' AND m.platform = 'meta'
    AND m.connection_id = p_connection AND m.ad_account_id = v_account
    AND m.external_account_id = p_account AND m.external_campaign_id = i.id
    AND m.data_fim IS DISTINCT FROM greatest(m.data_inicio, coalesce(i.end_date, p_today));

  FOR v_campaign IN
    INSERT INTO public.marketing_campaigns (
      user_id, imobiliaria, nome, canal, objetivo, status, data_inicio, data_fim,
      platform, connection_id, ad_account_id, external_account_id, external_campaign_id,
      source_url, sync_status
    )
    SELECT v_owner, 'morar', i.name, 'Facebook', i.objective, i.status,
      coalesce(i.start_date, least(i.end_date, p_today) - 89),
      greatest(i.start_date, coalesce(i.end_date, p_today)),
      'meta', p_connection, v_account, p_account, i.id, i.source_url, 'queued'
    FROM jsonb_to_recordset(p_campaigns) AS i(
      id text, name text, objective text, status text, start_date date, end_date date, source_url text
    )
    -- Keep any legacy registration available for explicit reconciliation.
    WHERE NOT EXISTS (
      SELECT 1 FROM public.marketing_campaigns m
      WHERE m.imobiliaria = 'morar' AND m.platform = 'meta'
        AND m.external_account_id = p_account AND m.external_campaign_id = i.id
    )
    ON CONFLICT (imobiliaria, platform, external_account_id, external_campaign_id)
      WHERE connection_id IS NOT NULL AND external_campaign_id IS NOT NULL DO NOTHING
    RETURNING id, data_inicio, data_fim
  LOOP
    v_until := least(v_campaign.data_fim, p_today);
    PERFORM public.ad_sync_enqueue(
      v_campaign.id, least(v_until, greatest(v_campaign.data_inicio, v_until - 89)),
      v_until, v_owner
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.morar_meta_import_campaigns(uuid, text, date, jsonb)
  FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.morar_meta_import_campaigns(uuid, text, date, jsonb)
  TO service_role;
