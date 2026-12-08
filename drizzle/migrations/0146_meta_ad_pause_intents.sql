CREATE TABLE IF NOT EXISTS public.meta_ad_pause_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE RESTRICT,
  connection_id uuid NOT NULL REFERENCES public.ad_platform_connections(id) ON DELETE RESTRICT,
  external_ad_id text NOT NULL CHECK (external_ad_id ~ '^[0-9]{1,80}$'),
  external_adset_id text NOT NULL CHECK (external_adset_id ~ '^[0-9]{1,80}$'),
  actor_id uuid NOT NULL,
  revision text NOT NULL CHECK (revision ~ '^[a-f0-9]{64}$'),
  state text NOT NULL CHECK (state IN ('sending', 'uncertain', 'done', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS meta_ad_pause_in_flight
  ON public.meta_ad_pause_intents(connection_id, external_ad_id)
  WHERE state IN ('sending','uncertain');
--> statement-breakpoint
ALTER TABLE public.meta_ad_pause_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.meta_ad_pause_intents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.meta_ad_pause_intents TO service_role;
CREATE POLICY meta_reviewer_block ON public.meta_ad_pause_intents AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.meta_ad_pause_intents AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());

--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.marketing_actor_can_act(p_actor uuid,p_action text,p_agency text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p_actor IS NOT NULL
 AND p_action=ANY(ARRAY['read_metrics','read_ad_budget','read_ad_billing','read_lead_contacts','manage_leads','create_draft','send_paused','change_budget','set_delivery','generate_report','financial_report','manage_connection','manage_manual','manage_all_manual'])
 AND (p_agency IS NULL OR p_agency=ANY(ARRAY['cordial','morar']))
 AND NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_actor AND role::text='atendimentos_viewer')
 AND CASE WHEN EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_actor AND role::text='meta_reviewer')
 THEN p_action='read_metrics' AND (p_agency IS NULL OR public.has_notification_agency_access(p_actor,p_agency))
 ELSE public.has_role(p_actor,'admin') OR (
   public.has_role(p_actor,'secretaria') AND NOT public.has_role(p_actor,'financeiro')
   AND (p_action=ANY(ARRAY['read_metrics','read_lead_contacts','manage_leads','create_draft','generate_report','manage_manual'])
     OR EXISTS(SELECT 1 FROM public.marketing_action_grants g WHERE g.user_id=p_actor AND g.action=p_action
       AND (p_agency IS NULL OR g.imobiliaria=p_agency) AND public.has_notification_agency_access(p_actor,g.imobiliaria))
     OR (p_action<>'manage_connection' AND EXISTS(SELECT 1 FROM public.marketing_action_grants g WHERE g.user_id=p_actor AND g.action='marketing_full'
       AND (p_agency IS NULL OR g.imobiliaria=p_agency) AND public.has_notification_agency_access(p_actor,g.imobiliaria))))
   AND (p_agency IS NULL OR public.has_notification_agency_access(p_actor,p_agency))) END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.marketing_action_permissions()RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_object_agg(agency,grants) FROM (SELECT agency,jsonb_object_agg(action,public.marketing_can_act(action,agency)) grants
 FROM unnest(ARRAY['cordial','morar']) agency CROSS JOIN unnest(ARRAY['read_metrics','read_ad_budget','read_ad_billing','read_lead_contacts','manage_leads','create_draft','send_paused','change_budget','set_delivery','generate_report','financial_report','manage_connection','manage_manual','manage_all_manual']) action GROUP BY agency) s
$$;
