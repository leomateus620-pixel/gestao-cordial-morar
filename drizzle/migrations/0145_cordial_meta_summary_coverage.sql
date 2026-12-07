CREATE OR REPLACE FUNCTION public.marketing_summary_for_period(p_ids uuid[],p_since date,p_until date,p_financial boolean,p_owned_only boolean DEFAULT false) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH scoped AS(SELECT c.*,coalesce(a.currency,CASE WHEN c.platform IS NULL THEN 'BRL' ELSE 'unknown' END) currency,a.timezone account_timezone
 FROM public.marketing_campaigns c LEFT JOIN public.ad_accounts a ON a.id=c.ad_account_id
 WHERE c.id=ANY(p_ids) AND (NOT p_owned_only OR c.user_id=auth.uid()) AND (p_since IS NULL OR c.data_fim>=p_since) AND (p_until IS NULL OR c.data_inicio<=p_until)),
 measured AS(SELECT c.*,d.days,d.leads,d.clicks,d.impressions,
 CASE WHEN d.days>0 THEN d.spend WHEN c.platform IS NULL AND (p_since IS NULL OR c.data_inicio>=p_since) AND (p_until IS NULL OR c.data_fim<=p_until) THEN c.investimento
 WHEN c.imobiliaria='cordial' AND c.platform='meta' AND p_since IS NOT NULL AND p_until IS NOT NULL
   AND public.ads_period_coverage(c.id,greatest(p_since,c.data_inicio),
     least(p_until,c.data_fim,(now() AT TIME ZONE coalesce(c.account_timezone,'UTC'))::date))='complete'
 THEN 0 ELSE NULL END period_spend
 FROM scoped c LEFT JOIN LATERAL(SELECT count(*) days,sum(leads) leads,sum(clicks) clicks,sum(impressions) impressions,sum(CASE WHEN metric_source='synced' THEN spend ELSE investimento END) spend FROM public.marketing_daily_metrics WHERE campaign_id=c.id AND(NOT p_owned_only OR user_id=auth.uid()) AND(p_since IS NULL OR data>=p_since) AND(p_until IS NULL OR data<=p_until)) d ON true)
 SELECT jsonb_build_object('spend',CASE WHEN p_financial AND count(*)>0 AND count(DISTINCT currency)=1 AND min(currency)<>'unknown' AND count(period_spend)=count(*) THEN sum(period_spend) ELSE NULL END,
 'leads',coalesce(sum(leads),0),'clicks',coalesce(sum(clicks),0),'impressions',coalesce(sum(impressions),0),'active_campaigns',count(*) FILTER(WHERE status='Ativa'),
 'currencies',coalesce(jsonb_agg(DISTINCT currency),'[]'::jsonb),'has_data',coalesce(bool_or(days>0 OR period_spend IS NOT NULL),false)) FROM measured
$$;
