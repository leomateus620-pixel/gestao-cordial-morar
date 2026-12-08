CREATE OR REPLACE FUNCTION public.marketing_campaigns_safe(p_imobiliaria text DEFAULT NULL,p_since date DEFAULT NULL,p_until date DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 50,p_search text DEFAULT NULL,p_platform text DEFAULT NULL,p_status text DEFAULT NULL,p_campaign_id uuid DEFAULT NULL,p_account_id text DEFAULT NULL,p_current_since date DEFAULT NULL,p_previous_until date DEFAULT NULL,p_owned_only boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; financial boolean:=CASE WHEN p_imobiliaria IS NOT NULL
  THEN public.marketing_can_act('financial_report',p_imobiliaria)
  ELSE public.marketing_can_act('financial_report','cordial') AND public.marketing_can_act('financial_report','morar') END; reviewer boolean:=public.is_meta_reviewer();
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
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.google_marketing_overview(
 p_agency text, p_account_id text, p_since date, p_until date,
 p_search text, p_status text, p_page integer, p_page_size integer, p_sort text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_catalog AS $$
DECLARE v_result jsonb; v_financial boolean; v_inconsistent boolean;
BEGIN
 IF public.is_meta_reviewer() OR NOT public.marketing_can_act('read_metrics',NULL)
    OR (p_agency IS NOT NULL AND NOT public.marketing_can_read(p_agency)) THEN
   RAISE EXCEPTION 'Sem permissão' USING ERRCODE='42501';
 END IF;
 IF (p_agency IS NOT NULL AND p_agency NOT IN ('cordial','morar'))
    OR (p_account_id IS NOT NULL AND p_account_id !~ '^[0-9]{10}$')
    OR p_since IS NULL OR p_until IS NULL OR p_until<p_since OR p_until-p_since>366
    OR coalesce(length(p_search),0)>100 OR coalesce(length(p_status),0)>40
    OR p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000
    OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100
    OR p_sort IS NULL OR p_sort NOT IN ('name_asc','name_desc','status_asc','updated_desc','cost_desc','impressions_desc','clicks_desc','conversions_desc','ctr_desc','cpc_desc','cost_per_conversion_desc') THEN
   RAISE EXCEPTION 'Escopo inválido' USING ERRCODE='22023';
 END IF;
 v_financial:=CASE WHEN p_agency IS NOT NULL THEN public.marketing_can_act('financial_report',p_agency)
   ELSE public.marketing_can_act('financial_report','cordial') AND public.marketing_can_act('financial_report','morar') END;
 IF p_sort IN ('cost_desc','impressions_desc','clicks_desc','conversions_desc','ctr_desc','cpc_desc','cost_per_conversion_desc') AND (p_agency IS NULL OR p_account_id IS NULL OR (p_sort IN ('cost_desc','cpc_desc','cost_per_conversion_desc') AND NOT v_financial)) THEN
   RAISE EXCEPTION 'Ordenação financeira requer permissão e conta específica' USING ERRCODE='42501';
 END IF;
 -- Even one agency/customer identifier may have conflicting connection metadata.
 -- Refuse ordering metrics across that inconsistency instead of comparing them.
 IF p_sort IN ('cost_desc','impressions_desc','clicks_desc','conversions_desc','ctr_desc','cpc_desc','cost_per_conversion_desc') THEN
   SELECT count(*)>0 AND (count(a.currency)<>count(*) OR count(a.timezone)<>count(*)
     OR count(DISTINCT a.currency)<>1 OR count(DISTINCT a.timezone)<>1)
   INTO v_inconsistent
   FROM public.marketing_campaigns c
   JOIN public.ad_accounts a ON a.id=c.ad_account_id AND a.connection_id=c.connection_id
     AND a.platform='google' AND a.external_account_id=c.external_account_id
   JOIN public.ad_platform_connections con ON con.id=c.connection_id AND con.platform='google'
     AND con.imobiliaria=c.imobiliaria AND con.external_account_id=c.external_account_id
   WHERE c.platform='google' AND c.imobiliaria=p_agency AND public.marketing_can_read(c.imobiliaria)
     AND c.external_account_id=p_account_id
     AND (nullif(p_search,'') IS NULL OR c.nome ILIKE '%'||p_search||'%')
     AND (nullif(p_status,'') IS NULL OR c.status=p_status);
   IF v_inconsistent THEN RAISE EXCEPTION 'Moeda ou fuso inconsistentes para ordenação' USING ERRCODE='22023'; END IF;
 END IF;
 WITH authorized_accounts AS MATERIALIZED (
   SELECT con.imobiliaria agency,a.external_account_id account_id,
     CASE WHEN count(a.name)=count(*) AND count(DISTINCT left(a.name,255))=1 THEN min(left(a.name,255)) END account_name
   FROM public.ad_accounts a JOIN public.ad_platform_connections con ON con.id=a.connection_id
     AND con.platform='google' AND con.external_account_id=a.external_account_id
   WHERE a.platform='google' AND a.external_account_id ~ '^[0-9]{10}$'
     AND con.imobiliaria IN ('cordial','morar') AND public.marketing_can_read(con.imobiliaria)
     AND (p_agency IS NULL OR con.imobiliaria=p_agency)
   GROUP BY con.imobiliaria,a.external_account_id
 ), filtered AS MATERIALIZED (
   SELECT c.id,c.nome,c.status,c.imobiliaria,c.external_account_id,c.last_synced_at,c.updated_at,c.data_inicio,c.data_fim,
          a.currency,a.timezone,left(a.name,255) account_name,
          c.provider_state,
          public.ads_period_coverage(c.id,greatest(p_since,c.data_inicio),
            least(p_until,(now() AT TIME ZONE coalesce(a.timezone,'UTC'))::date)) period_coverage
   FROM public.marketing_campaigns c
   JOIN public.ad_accounts a ON a.id=c.ad_account_id AND a.connection_id=c.connection_id
     AND a.platform='google' AND a.external_account_id=c.external_account_id
   JOIN public.ad_platform_connections con ON con.id=c.connection_id AND con.platform='google'
     AND con.imobiliaria=c.imobiliaria AND con.external_account_id=c.external_account_id
   WHERE c.platform='google' AND c.imobiliaria IN ('cordial','morar')
     AND public.marketing_can_read(c.imobiliaria)
     AND (p_agency IS NULL OR c.imobiliaria=p_agency)
     AND (p_account_id IS NULL OR c.external_account_id=p_account_id)
     AND (nullif(p_search,'') IS NULL OR c.nome ILIKE '%'||p_search||'%')
     AND (nullif(p_status,'') IS NULL OR c.status=p_status)
 ), observations AS MATERIALIZED (
   SELECT d.campaign_id,d.data,d.spend,d.impressions,d.clicks,d.conversions,d.attributed_leads
   FROM public.marketing_daily_metrics d JOIN filtered f ON f.id=d.campaign_id
   WHERE d.metric_source='synced' AND d.data BETWEEN p_since AND p_until
 ), campaign_metrics AS (
   SELECT f.*,count(o.data) n,
     CASE WHEN count(o.data)>0 AND count(o.spend)=count(o.data) THEN sum(o.spend) END cost,
     CASE WHEN count(o.data)>0 AND count(o.impressions)=count(o.data) THEN sum(o.impressions) END impressions,
     CASE WHEN count(o.data)>0 AND count(o.clicks)=count(o.data) THEN sum(o.clicks::numeric) END clicks,
     CASE WHEN count(o.data)>0 AND count(o.conversions)=count(o.data) THEN sum(o.conversions) END conversions,
     CASE WHEN count(o.data)>0 AND count(o.attributed_leads)=count(o.data) THEN sum(o.attributed_leads) END attributed_leads
   FROM filtered f LEFT JOIN observations o ON o.campaign_id=f.id
   GROUP BY f.id,f.nome,f.status,f.imobiliaria,f.external_account_id,f.last_synced_at,f.updated_at,f.data_inicio,f.data_fim,f.currency,f.timezone,f.account_name,f.provider_state,f.period_coverage
 ), paged AS (
   SELECT * FROM campaign_metrics
   ORDER BY CASE WHEN p_sort='name_asc' THEN lower(nome) END ASC,
            CASE WHEN p_sort='name_desc' THEN lower(nome) END DESC,
            CASE WHEN p_sort='status_asc' THEN lower(status) END ASC,
            CASE WHEN p_sort='updated_desc' THEN updated_at END DESC NULLS LAST,
            CASE WHEN p_sort='cost_desc' THEN cost END DESC NULLS LAST,
            CASE WHEN p_sort='impressions_desc' THEN impressions END DESC NULLS LAST,
            CASE WHEN p_sort='clicks_desc' THEN clicks END DESC NULLS LAST,
            CASE WHEN p_sort='conversions_desc' THEN conversions END DESC NULLS LAST,
            CASE WHEN p_sort='ctr_desc' AND impressions>0 THEN clicks/impressions END DESC NULLS LAST,
            CASE WHEN p_sort='cpc_desc' AND clicks>0 THEN cost/clicks END DESC NULLS LAST,
            CASE WHEN p_sort='cost_per_conversion_desc' AND conversions>0 THEN cost/conversions END DESC NULLS LAST,id
   LIMIT p_page_size OFFSET ((p_page-1)*p_page_size)
 ), consistency AS (
   SELECT count(*) n,
     count(*) FILTER (WHERE status='Ativa' AND provider_state IS NOT NULL) active_count,
     CASE
       WHEN count(*) FILTER(WHERE period_coverage<>'outside')=0 THEN 'unavailable'
       WHEN bool_and(period_coverage IN ('outside','complete')) THEN 'complete'
       WHEN bool_or(period_coverage IN ('complete','partial')) THEN 'partial'
       WHEN bool_or(period_coverage='pending') THEN 'pending'
       WHEN bool_or(period_coverage='error') THEN 'error'
       ELSE 'unavailable' END period_coverage,
     CASE WHEN count(*)>0 AND count(currency)=count(*) AND count(DISTINCT currency)=1 THEN min(currency) END currency,
     CASE WHEN count(*)>0 AND count(timezone)=count(*) AND count(DISTINCT timezone)=1 THEN min(timezone) END timezone,
     CASE WHEN count(*)>0 AND count(DISTINCT (imobiliaria,external_account_id))=1 THEN true ELSE false END single_account,
     CASE WHEN count(*)>0 AND count(DISTINCT (imobiliaria,external_account_id))=1 AND count(account_name)=count(*) AND count(DISTINCT account_name)=1 THEN min(account_name) END account_name,
     CASE WHEN count(*)>0 AND count(last_synced_at)=count(*) THEN min(last_synced_at) END last_collected_at
   FROM filtered
 ), totals AS (
   SELECT count(o.data) n,
     CASE WHEN count(o.data)>0 AND count(o.spend)=count(o.data) THEN sum(o.spend) END cost,
     CASE WHEN count(o.data)>0 AND count(o.impressions)=count(o.data) THEN sum(o.impressions) END impressions,
     CASE WHEN count(o.data)>0 AND count(o.clicks)=count(o.data) THEN sum(o.clicks::numeric) END clicks,
     CASE WHEN count(o.data)>0 AND count(o.conversions)=count(o.data) THEN sum(o.conversions) END conversions,
     CASE WHEN count(o.data)>0 AND count(o.attributed_leads)=count(o.data) THEN sum(o.attributed_leads) END attributed_leads
   FROM observations o
 ), series AS (
   SELECT o.data,count(*) n,
     CASE WHEN count(o.spend)=count(*) THEN sum(o.spend) END cost,
     CASE WHEN count(o.impressions)=count(*) THEN sum(o.impressions) END impressions,
     CASE WHEN count(o.clicks)=count(*) THEN sum(o.clicks::numeric) END clicks,
     CASE WHEN count(o.conversions)=count(*) THEN sum(o.conversions) END conversions,
     CASE WHEN count(o.data)>0 AND count(o.attributed_leads)=count(o.data) THEN sum(o.attributed_leads) END attributed_leads
   FROM observations o GROUP BY o.data
 )
 SELECT jsonb_build_object(
   'accounts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.account_id,'name',a.account_name,'agency',a.agency) ORDER BY a.agency,a.account_id) FROM authorized_accounts a),'[]'::jsonb),
   'coverage',CASE WHEN x.period_coverage='complete' AND t.n=0 THEN 'empty'
     WHEN x.period_coverage='complete' THEN 'complete'
     WHEN t.n>0 THEN 'partial' ELSE x.period_coverage END,
   'activeCampaigns',x.active_count,
   'currency',x.currency,'timezone',x.timezone,'accountName',x.account_name,'lastCollectedAt',x.last_collected_at,
   'summary',jsonb_build_object(
     'cost',CASE WHEN v_financial AND x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL THEN t.cost::text END,
     'impressions',CASE WHEN x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL THEN t.impressions::text END,
     'clicks',CASE WHEN x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL THEN t.clicks::text END,
     'ctr',CASE WHEN x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL AND t.impressions>0 THEN (100*t.clicks/t.impressions)::text END,
     'cpc',CASE WHEN v_financial AND x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL AND t.clicks>0 THEN (t.cost/t.clicks)::text END,
     'conversions',CASE WHEN x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL THEN t.conversions::text END,
     'attributedLeads',CASE WHEN x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL THEN t.attributed_leads::text END,
     'costPerConversion',CASE WHEN v_financial AND x.single_account AND x.currency IS NOT NULL AND x.timezone IS NOT NULL AND t.conversions>0 THEN (t.cost/t.conversions)::text END),
   'series',CASE WHEN NOT x.single_account OR x.currency IS NULL OR x.timezone IS NULL OR t.n=0 THEN NULL ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('date',s.data,'metrics',jsonb_build_object(
     'cost',CASE WHEN v_financial THEN s.cost::text END,'impressions',s.impressions::text,'clicks',s.clicks::text,'conversions',s.conversions::text,'attributedLeads',s.attributed_leads::text,
     'ctr',CASE WHEN s.impressions>0 THEN (100*s.clicks/s.impressions)::text END,
     'cpc',CASE WHEN v_financial AND s.clicks>0 THEN (s.cost/s.clicks)::text END,
     'costPerConversion',CASE WHEN v_financial AND s.conversions>0 THEN (s.cost/s.conversions)::text END)) ORDER BY s.data) FROM series s),'[]'::jsonb) END,
   'items',coalesce((SELECT jsonb_agg(jsonb_build_object(
     'id',p.id,'name',p.nome,'status',p.status,'nativeStatus',p.provider_state->>'nativeStatus','deliveryStatus',p.provider_state->>'deliveryStatus',
     'statusCheckedAt',p.provider_state->>'checkedAt','channelType',p.provider_state->>'channelType','channelSubtype',p.provider_state->>'channelSubtype',
     'accountId',p.external_account_id,'accountName',p.account_name,'agency',p.imobiliaria,'currency',p.currency,'timezone',p.timezone,'lastCollectedAt',p.last_synced_at,
     'dataInicio',p.data_inicio,'dataFim',p.data_fim,
     'coverage',CASE WHEN p.period_coverage='outside' AND p.n>0 THEN 'partial'
       WHEN p.period_coverage='outside' THEN 'unavailable'
       WHEN p.period_coverage='complete' AND p.n=0 THEN 'empty'
       WHEN p.period_coverage='complete' THEN 'complete'
       WHEN p.n>0 THEN 'partial' ELSE p.period_coverage END,
     'metrics',jsonb_build_object('cost',CASE WHEN v_financial AND p.currency IS NOT NULL AND p.timezone IS NOT NULL THEN p.cost::text END,
       'impressions',CASE WHEN p.currency IS NOT NULL AND p.timezone IS NOT NULL THEN p.impressions::text END,
       'clicks',CASE WHEN p.currency IS NOT NULL AND p.timezone IS NOT NULL THEN p.clicks::text END,
       'conversions',CASE WHEN p.currency IS NOT NULL AND p.timezone IS NOT NULL THEN p.conversions::text END,
       'attributedLeads',CASE WHEN p.currency IS NOT NULL AND p.timezone IS NOT NULL THEN p.attributed_leads::text END,
       'ctr',CASE WHEN p.currency IS NOT NULL AND p.timezone IS NOT NULL AND p.impressions>0 THEN (100*p.clicks/p.impressions)::text END,
       'cpc',CASE WHEN v_financial AND p.currency IS NOT NULL AND p.timezone IS NOT NULL AND p.clicks>0 THEN (p.cost/p.clicks)::text END,
       'costPerConversion',CASE WHEN v_financial AND p.currency IS NOT NULL AND p.timezone IS NOT NULL AND p.conversions>0 THEN (p.cost/p.conversions)::text END),
     'dailySeries',CASE WHEN p.n=0 OR p.currency IS NULL OR p.timezone IS NULL THEN NULL ELSE
       (SELECT jsonb_agg(jsonb_build_object('date',o.data,'metrics',jsonb_build_object(
          'cost',CASE WHEN v_financial THEN o.spend::text END,
          'impressions',o.impressions::text,'clicks',o.clicks::text,'conversions',o.conversions::text,'attributedLeads',o.attributed_leads::text,
          'ctr',CASE WHEN o.impressions>0 THEN (100*o.clicks::numeric/o.impressions)::text END,
          'cpc',CASE WHEN v_financial AND o.clicks>0 THEN (o.spend/o.clicks)::text END,
          'costPerConversion',CASE WHEN v_financial AND o.conversions>0 THEN (o.spend/o.conversions)::text END)) ORDER BY o.data)
        FROM observations o WHERE o.campaign_id=p.id) END)
     ORDER BY CASE WHEN p_sort='name_asc' THEN lower(p.nome) END ASC,
              CASE WHEN p_sort='name_desc' THEN lower(p.nome) END DESC,
              CASE WHEN p_sort='status_asc' THEN lower(p.status) END ASC,
              CASE WHEN p_sort='updated_desc' THEN p.updated_at END DESC NULLS LAST,
              CASE WHEN p_sort='cost_desc' THEN p.cost END DESC NULLS LAST,
              CASE WHEN p_sort='impressions_desc' THEN p.impressions END DESC NULLS LAST,
              CASE WHEN p_sort='clicks_desc' THEN p.clicks END DESC NULLS LAST,
              CASE WHEN p_sort='conversions_desc' THEN p.conversions END DESC NULLS LAST,
              CASE WHEN p_sort='ctr_desc' AND p.impressions>0 THEN p.clicks/p.impressions END DESC NULLS LAST,
              CASE WHEN p_sort='cpc_desc' AND p.clicks>0 THEN p.cost/p.clicks END DESC NULLS LAST,
              CASE WHEN p_sort='cost_per_conversion_desc' AND p.conversions>0 THEN p.cost/p.conversions END DESC NULLS LAST,p.id) FROM paged p),'[]'::jsonb),
   'total',x.n
 ) INTO v_result FROM consistency x CROSS JOIN totals t;
 RETURN v_result;
END $$;
