CREATE OR REPLACE FUNCTION public.marketing_campaigns_safe(p_imobiliaria text DEFAULT NULL,p_since date DEFAULT NULL,p_until date DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 50,p_search text DEFAULT NULL,p_platform text DEFAULT NULL,p_status text DEFAULT NULL,p_campaign_id uuid DEFAULT NULL,p_account_id text DEFAULT NULL,p_current_since date DEFAULT NULL,p_previous_until date DEFAULT NULL,p_owned_only boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; financial boolean:=public.marketing_can_act('financial_report'); reviewer boolean:=public.is_meta_reviewer();
BEGIN
 IF NOT public.marketing_can_act('read_metrics') THEN RAISE EXCEPTION 'Sem permissão' USING ERRCODE='42501'; END IF;
 WITH filtered AS(
 SELECT c.*,a.currency,a.timezone FROM public.marketing_campaigns c LEFT JOIN public.ad_accounts a ON a.id=c.ad_account_id
 WHERE (NOT p_owned_only OR c.user_id=auth.uid()) AND (p_campaign_id IS NULL OR c.id=p_campaign_id) AND public.marketing_can_read(c.imobiliaria) AND (NOT reviewer OR c.platform='meta') AND (p_imobiliaria IS NULL OR c.imobiliaria=p_imobiliaria)
 AND (p_since IS NULL OR c.data_fim>=p_since) AND (p_until IS NULL OR c.data_inicio<=p_until)
 AND (p_account_id IS NULL OR c.external_account_id=p_account_id) AND (reviewer OR p_search IS NULL OR c.nome ILIKE '%'||left(p_search,200)||'%') AND (p_platform IS NULL OR c.platform=p_platform OR(p_platform='manual' AND c.platform IS NULL)) AND (p_status IS NULL OR c.status=p_status)),
 paged AS(SELECT * FROM filtered ORDER BY data_inicio DESC,id LIMIT greatest(1,least(p_page_size,100)) OFFSET (greatest(1,p_page)-1)*greatest(1,least(p_page_size,100))),
 rendered AS(SELECT jsonb_build_object('id',c.id,'user_id',CASE WHEN reviewer THEN NULL ELSE c.user_id END,'imobiliaria',c.imobiliaria,'nome',CASE WHEN reviewer THEN 'Campanha Meta · '||right(c.id::text,6) ELSE c.nome END,'canal',c.canal,'objetivo',c.objetivo,'status',c.status,'data_inicio',c.data_inicio,'data_fim',c.data_fim,'responsavel',CASE WHEN reviewer THEN NULL ELSE c.responsavel END,'observacoes',CASE WHEN reviewer THEN NULL ELSE c.observacoes END,'diagnostico',CASE WHEN financial THEN c.diagnostico ELSE NULL END,'referencia_url',CASE WHEN reviewer THEN NULL ELSE c.referencia_url END,'leads_esperados',c.leads_esperados,'created_at',c.created_at,'updated_at',c.updated_at,'platform',c.platform,'external_campaign_id',c.external_campaign_id,'external_account_id',c.external_account_id,'source_url',CASE
 WHEN c.external_campaign_id~'^[0-9]{1,80}$' AND regexp_replace(c.external_account_id,'^act_','')~'^[0-9]{1,80}$' AND c.platform='meta'
 THEN 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act='||regexp_replace(c.external_account_id,'^act_','')||'&selected_campaign_ids='||c.external_campaign_id
 WHEN c.external_campaign_id~'^[0-9]{1,80}$' AND regexp_replace(c.external_account_id,'^act_','')~'^[0-9]{1,80}$' AND c.platform='google'
 THEN 'https://ads.google.com/aw/campaigns?__e='||regexp_replace(c.external_account_id,'^act_','')||'&campaignId='||c.external_campaign_id
 ELSE NULL END,'last_synced_at',c.last_synced_at,'sync_status',c.sync_status,'connection_id',c.connection_id,'ad_account_id',c.ad_account_id,'currency',c.currency,'timezone',c.timezone) || jsonb_build_object('investimento',CASE WHEN financial THEN c.investimento ELSE NULL END,
 'sync_error',CASE WHEN c.sync_error IS NULL THEN NULL ELSE 'Falha de sincronização. Consulte o diagnóstico.' END,
 'period_insights',CASE WHEN c.period_insights->>'since'=coalesce(p_current_since,p_since)::text AND c.period_insights->>'until'=p_until::text THEN CASE WHEN financial THEN c.period_insights ELSE jsonb_build_object('since',c.period_insights->'since','until',c.period_insights->'until','reach',c.period_insights->'reach','frequency',c.period_insights->'frequency','currency',c.period_insights->'currency','timezone',c.period_insights->'timezone','account_id',c.period_insights->'account_id','has_data',c.period_insights->'has_data') END ELSE NULL END,
 'provider_state',CASE WHEN c.imobiliaria='cordial' THEN c.provider_state END,
 'collection_range',CASE WHEN c.imobiliaria='cordial' AND c.platform='meta' AND p_until IS NOT NULL THEN
   jsonb_build_object('since',coalesce(p_current_since,p_since),'until',p_until) END,
 'collection_coverage',CASE WHEN c.imobiliaria='cordial' AND c.platform='meta' THEN
   public.ads_period_coverage(c.id,greatest(coalesce(p_current_since,p_since),c.data_inicio),
     least(p_until,(now() AT TIME ZONE coalesce(c.timezone,'UTC'))::date)) END,
 'daily_metrics',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'campaign_id',d.campaign_id,'user_id',CASE WHEN reviewer THEN NULL ELSE d.user_id END,'data',d.data,'leads',d.leads,'clicks',d.clicks,'accesses',d.accesses,'views',d.views,'impressions',d.impressions,'reach',NULL,'frequency',NULL,'ctr',d.ctr,'conversions',d.conversions,'conversion_event',d.conversion_event,'metric_source',d.metric_source,'lead_action_type',d.lead_action_type,'landing_page_views',d.landing_page_views)||jsonb_build_object('investimento',CASE WHEN financial THEN d.investimento ELSE NULL END,'spend',CASE WHEN financial THEN d.spend ELSE NULL END,'cpc',CASE WHEN financial THEN d.cpc ELSE NULL END,'cpm',CASE WHEN financial THEN d.cpm ELSE NULL END) ORDER BY d.data)
 FROM public.marketing_daily_metrics d WHERE d.campaign_id=c.id AND (NOT p_owned_only OR d.user_id=auth.uid()) AND (p_since IS NULL OR d.data>=p_since) AND (p_until IS NULL OR d.data<=p_until)),'[]'::jsonb)) AS value FROM paged c)
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(value) FROM rendered),'[]'::jsonb),'total',(SELECT count(*) FROM filtered),'financial_visible',financial,
 'summary',jsonb_build_object('current',public.marketing_summary_for_period(ARRAY(SELECT id FROM filtered),coalesce(p_current_since,p_since),p_until,financial,p_owned_only),'previous',CASE WHEN p_previous_until IS NOT NULL THEN public.marketing_summary_for_period(ARRAY(SELECT id FROM filtered),p_since,p_previous_until,financial,p_owned_only) ELSE NULL END)) INTO result;
 RETURN result;
END $$;
