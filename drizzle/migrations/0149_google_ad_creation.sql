CREATE TABLE public.google_ad_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.ad_platform_connections(id) ON DELETE RESTRICT,
  imobiliaria text NOT NULL CHECK (imobiliaria IN ('cordial', 'morar')),
  account_id text NOT NULL CHECK (account_id ~ '^[0-9]{10}$'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 64000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX google_ad_drafts_scope ON public.google_ad_drafts(imobiliaria, connection_id, updated_at DESC);
--> statement-breakpoint
CREATE TABLE public.google_ad_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.google_ad_drafts(id) ON DELETE RESTRICT,
  draft_revision integer NOT NULL,
  actor_id uuid NOT NULL,
  state text NOT NULL CHECK (state IN ('sending','uncertain','rejected','confirmed','linked')),
  external_campaign_id text CHECK (external_campaign_id ~ '^[0-9]{1,20}$'),
  local_campaign_id uuid REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  evidence jsonb,
  error_code text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(draft_id, draft_revision)
);
CREATE UNIQUE INDEX google_ad_commands_in_flight ON public.google_ad_commands(draft_id)
  WHERE state <> 'rejected';
--> statement-breakpoint
ALTER TABLE public.google_ad_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_ad_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.google_ad_drafts, public.google_ad_commands FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.google_ad_drafts, public.google_ad_commands TO service_role;
CREATE POLICY meta_reviewer_block ON public.google_ad_drafts AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.google_ad_drafts AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
CREATE POLICY meta_reviewer_block ON public.google_ad_commands AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_meta_reviewer()) WITH CHECK (NOT public.is_meta_reviewer());
CREATE POLICY atendimentos_viewer_block ON public.google_ad_commands AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_atendimentos_viewer()) WITH CHECK (NOT public.is_atendimentos_viewer());
--> statement-breakpoint
INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('google-ad-drafts', 'google-ad-drafts', false, 5242880, ARRAY['image/jpeg','image/png']);
CREATE POLICY google_ad_draft_objects_service_only ON storage.objects AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'google-ad-drafts') WITH CHECK (bucket_id <> 'google-ad-drafts');
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.marketing_actor_can_act(p_actor uuid,p_action text,p_agency text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p_actor IS NOT NULL
 AND p_action=ANY(ARRAY['read_metrics','read_ad_budget','read_ad_billing','read_lead_contacts','manage_leads','create_draft','send_paused','change_budget','set_delivery','generate_report','financial_report','manage_connection','manage_manual','manage_all_manual','google_manage_campaigns'])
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
 FROM unnest(ARRAY['cordial','morar']) agency CROSS JOIN unnest(ARRAY['read_metrics','read_ad_budget','read_ad_billing','read_lead_contacts','manage_leads','create_draft','send_paused','change_budget','set_delivery','generate_report','financial_report','manage_connection','manage_manual','manage_all_manual','google_manage_campaigns']) action GROUP BY agency) s
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.ad_connections_public() RETURNS TABLE(id uuid,user_id uuid,imobiliaria text,platform text,account_label text,expires_at timestamptz,scopes text,status text,last_error text,updated_at timestamptz,credential_mode text,app_id text,page_id text,external_account_id text,capabilities jsonb,last_diagnosed_at timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT c.id,CASE WHEN public.is_meta_reviewer() THEN NULL ELSE c.user_id END,c.imobiliaria,c.platform,CASE WHEN public.is_meta_reviewer() THEN 'Meta Ads' ELSE c.account_label END,c.expires_at,c.scopes,c.status,
 CASE WHEN c.last_error IS NULL THEN NULL ELSE 'Falha na conexão. Execute o diagnóstico.' END,c.updated_at,c.credential_mode,c.app_id,c.page_id,c.external_account_id,c.capabilities,c.last_diagnosed_at
 FROM public.ad_platform_connections c WHERE ((c.platform='meta' AND public.marketing_can_act('read_ad_budget',c.imobiliaria)) OR (c.platform='google' AND public.marketing_can_act('google_manage_campaigns',c.imobiliaria)) OR public.marketing_can_act('manage_connection') OR (public.is_meta_reviewer() AND c.platform='meta' AND public.marketing_can_read(c.imobiliaria)))
$$;

--> statement-breakpoint
CREATE FUNCTION public.google_ad_save_draft(
  p_actor uuid, p_connection uuid, p_agency text, p_account text, p_id uuid, p_revision integer, p_payload jsonb
) RETURNS public.google_ad_drafts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.google_ad_drafts;
BEGIN
  IF NOT public.marketing_actor_can_act(p_actor,'google_manage_campaigns',p_agency)
     OR NOT EXISTS (SELECT 1 FROM public.ad_platform_connections c WHERE c.id=p_connection
       AND c.imobiliaria=p_agency AND c.platform='google' AND c.external_account_id=p_account) THEN
    RAISE EXCEPTION 'Google action forbidden' USING ERRCODE='42501';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.google_ad_drafts(connection_id,imobiliaria,account_id,payload,created_by)
      VALUES(p_connection,p_agency,p_account,p_payload,p_actor) RETURNING * INTO d;
    RETURN d;
  END IF;
  SELECT * INTO d FROM public.google_ad_drafts WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR d.connection_id<>p_connection OR d.imobiliaria<>p_agency OR d.account_id<>p_account
     OR d.revision IS DISTINCT FROM p_revision
     OR EXISTS(SELECT 1 FROM public.google_ad_commands c WHERE c.draft_id=d.id AND c.state<>'rejected') THEN
    RAISE EXCEPTION 'Google draft revision conflict' USING ERRCODE='40001';
  END IF;
  UPDATE public.google_ad_drafts SET payload=p_payload,revision=revision+1,updated_at=now()
    WHERE id=p_id RETURNING * INTO d;
  RETURN d;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.google_ad_begin_creation(p_actor uuid, p_id uuid, p_revision integer, p_command uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.google_ad_drafts; submitted uuid;
BEGIN
  SELECT * INTO d FROM public.google_ad_drafts WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR NOT public.marketing_actor_can_act(p_actor,'google_manage_campaigns',d.imobiliaria)
     OR NOT EXISTS (SELECT 1 FROM public.ad_platform_connections c WHERE c.id=d.connection_id
       AND c.imobiliaria=d.imobiliaria AND c.platform='google' AND c.external_account_id=d.account_id
       AND c.status='connected') THEN
    RAISE EXCEPTION 'Google action forbidden' USING ERRCODE='42501';
  END IF;
  IF d.revision IS DISTINCT FROM p_revision THEN
    RAISE EXCEPTION 'Google draft revision conflict' USING ERRCODE='40001';
  END IF;
  INSERT INTO public.google_ad_commands(id,draft_id,draft_revision,actor_id,state)
    VALUES(p_command,p_id,p_revision,p_actor,'sending')
    ON CONFLICT DO NOTHING RETURNING id INTO submitted;
  RETURN submitted;
END $$;
REVOKE ALL ON FUNCTION public.google_ad_save_draft(uuid,uuid,text,text,uuid,integer,jsonb),
  public.google_ad_begin_creation(uuid,uuid,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.google_ad_save_draft(uuid,uuid,text,text,uuid,integer,jsonb),
  public.google_ad_begin_creation(uuid,uuid,integer,uuid) TO service_role;
