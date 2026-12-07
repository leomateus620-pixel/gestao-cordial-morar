ALTER TABLE public.marketing_campaigns ADD COLUMN IF NOT EXISTS provider_state jsonb;
ALTER TABLE public.marketing_daily_metrics
  ADD COLUMN IF NOT EXISTS attributed_leads numeric,
  ADD COLUMN IF NOT EXISTS conversion_event text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ad_sync_campaign_coverage_idx
  ON public.ad_sync_jobs (campaign_id, status, range_start, range_end)
  WHERE status IN ('done','queued','running','error','partial');
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.cordial_ads_import_inventory(
  p_connection uuid, p_platform text, p_account text, p_today date, p_campaigns jsonb
) RETURNS integer LANGUAGE plpgsql SET search_path=public,pg_catalog AS $$
DECLARE v_owner uuid; v_account uuid; v_campaign record; v_count integer := 0;
BEGIN
  SELECT c.user_id,a.id INTO v_owner,v_account
  FROM public.ad_platform_connections c JOIN public.ad_accounts a ON a.connection_id=c.id
    AND a.platform=p_platform AND a.external_account_id=p_account
  WHERE c.id=p_connection AND c.imobiliaria='cordial'
    AND c.platform=p_platform AND c.status='connected'
    AND ((p_platform='meta' AND c.credential_mode='system_user') OR (p_platform='google' AND c.credential_mode='oauth'))
    AND regexp_replace(c.external_account_id,'^act_','')=p_account FOR SHARE OF c;
  IF NOT FOUND OR p_today IS NULL THEN RAISE EXCEPTION 'Cordial account mismatch'; END IF;

  UPDATE public.marketing_campaigns m SET
    nome=i.name, status=i.status,
    data_inicio=coalesce(i.start_date,m.data_inicio),
    data_fim=greatest(coalesce(i.start_date,m.data_inicio),coalesce(i.end_date,p_today)),
    provider_state=i.provider_state || jsonb_build_object('checkedAt',now())
  FROM jsonb_to_recordset(p_campaigns) AS i(id text,name text,status text,start_date date,end_date date,provider_state jsonb)
  WHERE m.connection_id=p_connection AND m.ad_account_id=v_account AND m.imobiliaria='cordial'
    AND m.platform=p_platform AND m.external_account_id=p_account AND m.external_campaign_id=i.id;

  FOR v_campaign IN
    INSERT INTO public.marketing_campaigns (
      user_id,imobiliaria,nome,canal,objetivo,status,data_inicio,data_fim,
      platform,connection_id,ad_account_id,external_account_id,external_campaign_id,source_url,sync_status,provider_state
    )
    SELECT v_owner,'cordial',i.name,CASE WHEN p_platform='google' THEN 'Google' ELSE 'Facebook' END,
      i.objective,i.status,coalesce(i.start_date,least(i.end_date,p_today)-27),
      greatest(i.start_date,coalesce(i.end_date,p_today)),p_platform,p_connection,v_account,p_account,i.id,
      i.source_url,'queued',i.provider_state || jsonb_build_object('checkedAt',now())
    FROM jsonb_to_recordset(p_campaigns) AS i(
      id text,name text,objective text,status text,start_date date,end_date date,source_url text,provider_state jsonb)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.marketing_campaigns m WHERE m.imobiliaria='cordial' AND m.platform=p_platform
        AND m.external_account_id=p_account AND m.external_campaign_id=i.id
    )
    ON CONFLICT (imobiliaria,platform,external_account_id,external_campaign_id)
      WHERE connection_id IS NOT NULL AND external_campaign_id IS NOT NULL DO NOTHING
    RETURNING id,data_inicio,data_fim
  LOOP
    PERFORM public.ad_sync_enqueue(v_campaign.id,
      least(p_today,v_campaign.data_fim,greatest(v_campaign.data_inicio,p_today-27)),
      least(p_today,v_campaign.data_fim),v_owner);
    v_count:=v_count+1;
  END LOOP;
  RETURN v_count;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.ads_period_coverage(p_campaign uuid,p_since date,p_until date)
RETURNS text LANGUAGE sql STABLE SET search_path=public,pg_catalog AS $$
 SELECT CASE
   WHEN p_since IS NULL OR p_until IS NULL OR p_since>p_until THEN 'outside'
   WHEN coalesce(range_agg(daterange(range_start,range_end,'[]')) FILTER(WHERE status='done'),'{}'::datemultirange)
     @> daterange(p_since,p_until,'[]') THEN 'complete'
   WHEN count(*) FILTER(WHERE status='done')>0 THEN 'partial'
   WHEN count(*) FILTER(WHERE status IN ('queued','running'))>0 THEN 'pending'
   WHEN count(*) FILTER(WHERE status IN ('error','partial'))>0 THEN 'error'
   ELSE 'unavailable' END
 FROM public.ad_sync_jobs
 WHERE campaign_id=p_campaign AND status IN ('done','queued','running','error','partial')
   AND range_start<=p_until AND range_end>=p_since
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.cordial_ads_request_period(p_platform text,p_account text,p_since date,p_until date)
RETURNS integer LANGUAGE plpgsql SET search_path=public,pg_catalog AS $$
DECLARE v_row record; v_count integer := 0;
BEGIN
  IF p_platform NOT IN ('meta','google') OR p_since IS NULL OR p_until IS NULL
     OR p_until<p_since OR p_until-p_since>93 THEN RAISE EXCEPTION 'Invalid ads period'; END IF;
  -- The inventory verifies start, account and time zone before a history request can queue work.
  FOR v_row IN
    SELECT m.id,m.user_id,greatest(p_since,m.data_inicio,
      CASE WHEN p_platform='meta' THEN ((now() AT TIME ZONE a.timezone)::date - interval '37 months')::date ELSE p_since END) AS first_day,
      least(p_until,(now() AT TIME ZONE a.timezone)::date) AS last_day
    FROM public.marketing_campaigns m
    JOIN public.ad_accounts a ON a.id=m.ad_account_id AND a.external_account_id=m.external_account_id
    JOIN public.ad_platform_connections c ON c.id=m.connection_id AND c.id=a.connection_id
      AND c.platform=p_platform AND c.imobiliaria='cordial' AND c.status='connected'
      AND regexp_replace(c.external_account_id,'^act_','')=m.external_account_id
    WHERE m.imobiliaria='cordial' AND m.platform=p_platform AND m.provider_state IS NOT NULL
      AND m.data_inicio<=p_until AND (p_account IS NULL OR m.external_account_id=p_account)
      AND NOT EXISTS (SELECT 1 FROM public.ad_sync_jobs j WHERE j.campaign_id=m.id
        AND (j.status IN ('queued','running') OR
          (j.status IN ('error','partial') AND j.finished_at>now()-interval '6 hours'
            AND j.range_start<=p_until AND j.range_end>=p_since)))
    ORDER BY (m.status='Ativa') DESC,m.data_inicio DESC,m.id
  LOOP
    IF public.ads_period_coverage(v_row.id,v_row.first_day,v_row.last_day) IN ('outside','complete') THEN CONTINUE; END IF;
    PERFORM public.ad_sync_enqueue(v_row.id,v_row.first_day,v_row.last_day,v_row.user_id);
    v_count:=v_count+1;
    EXIT WHEN v_count>=16;
  END LOOP;
  RETURN v_count;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.cordial_ads_import_inventory(uuid,text,text,date,jsonb),
  public.ads_period_coverage(uuid,date,date),public.cordial_ads_request_period(text,text,date,date)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cordial_ads_import_inventory(uuid,text,text,date,jsonb),
  public.ads_period_coverage(uuid,date,date),public.cordial_ads_request_period(text,text,date,date) TO service_role;
--> statement-breakpoint
DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL AND EXISTS (SELECT 1 FROM cron.job WHERE jobname='meta-ads-sync') THEN
    PERFORM cron.alter_job(job_id:=(SELECT jobid FROM cron.job WHERE jobname='meta-ads-sync'),schedule:='0 * * * *',active:=true);
  END IF;
END $$;

--> statement-breakpoint
-- Google conversions are a fractional attributed metric, not CRM leads.
-- Keep Meta's historical conversion/lead contract and existing lease/reconciliation behavior.
CREATE OR REPLACE FUNCTION public.ad_sync_commit(p_job_id uuid,p_worker_id uuid,p_metrics jsonb,p_campaign jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j public.ad_sync_jobs;c public.marketing_campaigns;d jsonb;
BEGIN
 SELECT * INTO j FROM public.ad_sync_jobs WHERE id=p_job_id FOR UPDATE;
 IF j.id IS NULL OR j.status<>'running' OR j.worker_id IS DISTINCT FROM p_worker_id OR j.lease_until<now() THEN RAISE EXCEPTION 'Stale sync lease'; END IF;
 SELECT * INTO c FROM public.marketing_campaigns WHERE id=j.campaign_id FOR UPDATE;
 IF c.connection_id IS NULL THEN RAISE EXCEPTION 'Campaign connection missing'; END IF;
 IF jsonb_typeof(p_metrics)<>'array' OR jsonb_array_length(p_metrics)>367 THEN RAISE EXCEPTION 'Invalid metric range'; END IF;
 IF EXISTS(SELECT 1 FROM public.marketing_daily_metrics WHERE campaign_id=c.id AND data BETWEEN j.range_start AND j.range_end AND metric_source='manual') THEN RAISE EXCEPTION 'Manual metrics require explicit reconciliation'; END IF;
 FOR d IN SELECT value FROM jsonb_array_elements(p_metrics) LOOP
 IF c.platform='google' AND (NOT (d ? 'conversions') OR d->>'conversions' IS NULL) THEN RAISE EXCEPTION 'Google conversions missing from metrics payload'; END IF;
 IF (d->>'date')::date NOT BETWEEN j.range_start AND j.range_end THEN RAISE EXCEPTION 'Metric outside job range'; END IF;
 IF EXISTS(SELECT 1 FROM public.marketing_daily_metrics WHERE campaign_id=c.id AND data=(d->>'date')::date AND metric_source='manual') THEN RAISE EXCEPTION 'Manual metrics require explicit reconciliation'; END IF;
 INSERT INTO public.marketing_daily_metrics(campaign_id,user_id,data,leads,clicks,accesses,views,investimento,impressions,reach,frequency,spend,cpc,cpm,ctr,conversions,metric_source,provider_actions,lead_action_type,landing_page_views,attributed_leads,conversion_event)
 VALUES(c.id,c.user_id,(d->>'date')::date,coalesce((d->>'leads')::integer,0),coalesce((d->>'clicks')::integer,0),0,0,coalesce((d->>'spend')::numeric,0),(d->>'impressions')::numeric,(d->>'reach')::numeric,(d->>'frequency')::numeric,(d->>'spend')::numeric,(d->>'cpc')::numeric,(d->>'cpm')::numeric,(d->>'ctr')::numeric,CASE WHEN c.platform='google' THEN (d->>'conversions')::numeric WHEN c.imobiliaria='cordial' THEN (d->>'conversions')::numeric ELSE (d->>'leads')::numeric END,'synced',d->'provider_actions',d->>'lead_action_type',(d->>'landing_page_views')::numeric,(d->>'attributed_leads')::numeric,d->>'conversion_event')
 ON CONFLICT(campaign_id,data) DO UPDATE SET leads=excluded.leads,clicks=excluded.clicks,investimento=excluded.investimento,impressions=excluded.impressions,reach=excluded.reach,frequency=excluded.frequency,spend=excluded.spend,cpc=excluded.cpc,cpm=excluded.cpm,ctr=excluded.ctr,conversions=excluded.conversions,provider_actions=excluded.provider_actions,lead_action_type=excluded.lead_action_type,landing_page_views=excluded.landing_page_views,attributed_leads=coalesce(excluded.attributed_leads,marketing_daily_metrics.attributed_leads),conversion_event=excluded.conversion_event;
 END LOOP;
 DELETE FROM public.marketing_daily_metrics d WHERE d.campaign_id=c.id AND d.metric_source='synced' AND d.data BETWEEN j.range_start AND j.range_end AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_metrics) m WHERE (m->>'date')::date=d.data);
 UPDATE public.marketing_campaigns SET nome=coalesce(nullif(p_campaign->>'nome',''),nome),status=coalesce(nullif(p_campaign->>'status',''),status),period_insights=p_campaign->'period_insights',last_synced_at=now(),sync_status='synced',sync_error=NULL,investimento=coalesce((SELECT sum(spend) FROM public.marketing_daily_metrics WHERE campaign_id=c.id),0) WHERE id=c.id;
 UPDATE public.ad_sync_jobs SET status='done',finished_at=now(),error=NULL,worker_id=NULL,lease_until=NULL WHERE id=j.id;
END $$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.ad_sync_commit(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.ad_sync_commit(uuid,uuid,jsonb,jsonb) TO service_role;
--> statement-breakpoint
-- Operations can drain already queued backfill without repeating the hourly discovery.

CREATE OR REPLACE FUNCTION public.ads_backfill_dispatch() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,net AS $$
DECLARE tok text;
BEGIN
 SELECT value#>>'{}' INTO tok FROM public.app_settings WHERE key='worker_hook_token';
 IF tok IS NULL OR tok='' THEN RETURN NULL; END IF;
 RETURN net.http_post(url:='https://project--feb646c9-c19a-4360-8cc9-bec5237532ea.lovable.app/api/public/hooks/ads-sync',
   headers:=jsonb_build_object('Content-Type','application/json','apikey',tok),body:='{"backfill":true}'::jsonb,timeout_milliseconds:=120000);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ads_backfill_dispatch() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_backfill_dispatch() TO service_role;
