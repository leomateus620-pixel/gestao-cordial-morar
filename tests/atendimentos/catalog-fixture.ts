export const setup = `
CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('qa.actor_id',true)::uuid $$;
CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce($2=ANY(string_to_array(current_setting('qa.roles',true),',')),false) $$;
CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'meta_reviewer') $$;
CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'atendimentos_viewer') $$;
CREATE FUNCTION public.current_user_has_notification_agency_access(text) RETURNS boolean LANGUAGE sql AS $$
  SELECT auth.uid() IS NOT NULL AND ($1='ambas' OR $1=ANY(string_to_array(current_setting('qa.agencies',true),',')))
$$;
CREATE TABLE public.properties(id uuid PRIMARY KEY, created_at timestamptz DEFAULT now(), providers text[] DEFAULT '{cordial}',
  carteira text DEFAULT 'cordial', operacao text DEFAULT 'venda', tipo text DEFAULT 'Casa', cidade text DEFAULT 'Santa Rosa',
  bairro text DEFAULT 'Centro', uf text DEFAULT 'RS', valor_modo text DEFAULT 'fixo', valor numeric DEFAULT 250000,
  area_principal numeric DEFAULT 120, area_tipo text DEFAULT 'total', area_total_unidade text, area_construida_unidade text,
  area_terreno_unidade text, area_privativa_unidade text, dormitorios int DEFAULT 2, vagas int DEFAULT 1,
  codigo text, referencia text, source_property_id text, codigo_cordial text, codigo_morar text,
  nome_empreendimento text, seo_titulo text, localizacao_exibida text, situacao_rank int DEFAULT 0,
  is_draft boolean DEFAULT false, removal_state text);
CREATE VIEW public.properties_catalog WITH(security_invoker=true) AS SELECT * FROM public.properties;
CREATE TABLE public.property_images(id uuid PRIMARY KEY, property_id uuid, position integer, storage_path text,
  processed_storage_path text, pending_remote_delete boolean);
CREATE TABLE public.attendances(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_by uuid, corretor_id text,
  imovel_id uuid, imovel_ref text, imovel_codigo text, imovel_descricao text, imovel_endereco text, imovel_bairro text,
  imovel_cidade text, imovel_tipo text, imovel_valor numeric, finalidade text DEFAULT 'compra',
  imobiliaria text DEFAULT 'cordial', cliente_nome text, updated_at timestamptz DEFAULT clock_timestamp());
CREATE FUNCTION public.touch_attendance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN new.updated_at:=clock_timestamp(); RETURN new; END
$$;
CREATE TRIGGER attendance_stamp BEFORE UPDATE ON public.attendances FOR EACH ROW EXECUTE FUNCTION public.touch_attendance();
ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
CREATE POLICY member ON public.attendances TO authenticated USING (
  (created_by=auth.uid() OR corretor_id=auth.uid()::text OR public.has_role(auth.uid(),'secretaria'))
  AND public.current_user_has_notification_agency_access(imobiliaria));
GRANT SELECT ON public.properties_catalog, public.properties, public.property_images TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.attendances TO authenticated;
`;
