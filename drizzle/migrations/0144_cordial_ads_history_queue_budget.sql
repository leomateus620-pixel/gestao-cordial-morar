CREATE OR REPLACE FUNCTION public.cordial_ads_request_period(p_platform text,p_account text,p_since date,p_until date)
RETURNS integer LANGUAGE plpgsql SET search_path=public,pg_catalog AS $$
DECLARE v_row record; v_count integer := 0; v_pending integer;
BEGIN
  IF p_platform IS NULL OR p_platform NOT IN ('meta','google') OR p_since IS NULL OR p_until IS NULL
     OR p_until<p_since OR p_until-p_since>93 THEN RAISE EXCEPTION 'Invalid ads period'; END IF;
  -- Keep concurrent visits from filling the hourly queue with historical work.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('cordial-ads-history:'||p_platform,0)) THEN
    RETURN 0;
  END IF;
  SELECT count(*) INTO v_pending
  FROM public.ad_sync_jobs j JOIN public.marketing_campaigns m ON m.id=j.campaign_id
  WHERE j.status IN ('queued','running') AND m.imobiliaria='cordial' AND m.platform=p_platform;
  IF v_pending>=4 THEN RETURN 0; END IF;
  -- The inventory verifies start, account and time zone before a history request can queue work.
  FOR v_row IN
    SELECT m.id,m.user_id,greatest(p_since,m.data_inicio,
      CASE WHEN p_platform='meta' THEN ((now() AT TIME ZONE a.timezone)::date - interval '37 months')::date ELSE p_since END) AS first_day,
      least(p_until,m.data_fim,(now() AT TIME ZONE a.timezone)::date) AS last_day
    FROM public.marketing_campaigns m
    JOIN public.ad_accounts a ON a.id=m.ad_account_id AND a.external_account_id=m.external_account_id
    JOIN public.ad_platform_connections c ON c.id=m.connection_id AND c.id=a.connection_id
      AND c.platform=p_platform AND c.imobiliaria='cordial' AND c.status='connected'
      AND regexp_replace(c.external_account_id,'^act_','')=m.external_account_id
    WHERE m.imobiliaria='cordial' AND m.platform=p_platform AND m.provider_state IS NOT NULL
      AND m.data_inicio<=p_until AND m.data_fim>=p_since
      AND (p_account IS NULL OR m.external_account_id=p_account)
      AND NOT EXISTS (SELECT 1 FROM public.ad_sync_jobs j WHERE j.campaign_id=m.id
        AND (j.status IN ('queued','running') OR
          (j.status IN ('error','partial') AND j.finished_at>now()-interval '6 hours'
            AND j.range_start<=p_until AND j.range_end>=p_since)))
    ORDER BY (m.status='Ativa') DESC,m.data_inicio DESC,m.id
  LOOP
    IF public.ads_period_coverage(v_row.id,v_row.first_day,v_row.last_day) IN ('outside','complete') THEN CONTINUE; END IF;
    PERFORM public.ad_sync_enqueue(v_row.id,v_row.first_day,v_row.last_day,v_row.user_id);
    v_count:=v_count+1;
    EXIT WHEN v_count+v_pending>=4;
  END LOOP;
  RETURN v_count;
END $$;
