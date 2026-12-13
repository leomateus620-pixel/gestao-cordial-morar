-- Synthetic shape for the existing assignment, auth, notification and queue contracts.
CREATE TABLE profiles(id uuid PRIMARY KEY,nome text,email text,roles text[],agencies text[]);
INSERT INTO profiles VALUES
 ('00000000-0000-4000-8000-000000000001','Gestão','operacao@example.invalid','{secretaria}','{cordial,morar}'),
 ('00000000-0000-4000-8000-000000000002','Responsável','agente@example.invalid','{corretor}','{cordial,morar}'),
 ('00000000-0000-4000-8000-000000000003','Outro','outro@example.invalid','{corretor}','{cordial}'),
 ('00000000-0000-4000-8000-000000000004','Consulta','consulta@example.invalid','{atendimentos_viewer,admin}','{cordial,morar}'),
 ('00000000-0000-4000-8000-000000000005','Revisão','meta@example.invalid','{meta_reviewer,admin}','{cordial,morar}'),
 ('00000000-0000-4000-8000-000000000006','Outra marca','outra@example.invalid','{secretaria}','{morar}');
CREATE OR REPLACE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT EXISTS(SELECT FROM public.profiles WHERE id=$1 AND $2=ANY(roles))
$$;
CREATE FUNCTION public.has_notification_agency_access(uuid,text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT $1 IS NOT NULL AND ($2 IS NULL OR EXISTS(SELECT FROM public.profiles
   WHERE id=$1 AND ($2=ANY(agencies) OR ($2='ambas' AND cardinality(agencies)>0))))
$$;
REVOKE ALL ON FUNCTION public.has_notification_agency_access(uuid,text) FROM PUBLIC,authenticated;
CREATE OR REPLACE FUNCTION public.current_user_has_notification_agency_access(text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT public.has_notification_agency_access(auth.uid(),$1)
$$;
CREATE FUNCTION public.list_assignable_brokers(text) RETURNS TABLE(id uuid,nome text,agencies text[]) LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT p.id,p.nome,array_agg(DISTINCT b ORDER BY b)
 FROM public.profiles p CROSS JOIN LATERAL unnest(p.agencies) b
 WHERE (public.has_role(p.id,'corretor') OR public.has_role(p.id,'admin'))
   AND (public.has_role(auth.uid(),'secretaria') OR public.has_role(auth.uid(),'admin') OR auth.uid()=p.id)
   AND public.has_notification_agency_access(auth.uid(),b) AND ($1 IS NULL OR $1='ambas' OR b=$1)
 GROUP BY p.id,p.nome
$$;
CREATE FUNCTION public.phone_key(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN length(d)>=8 THEN right(d,8) END FROM (SELECT regexp_replace($1,'[^0-9]','','g') d) n
$$;
CREATE TABLE clients(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),created_by uuid,brand text,full_name text,phone text,email text,
 document text,assigned_broker_id text,updated_at timestamptz DEFAULT now(),created_at timestamptz DEFAULT now());
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY member ON clients TO authenticated USING (public.has_role(auth.uid(),'secretaria') OR created_by=auth.uid() OR assigned_broker_id=auth.uid()::text);
GRANT SELECT ON clients TO authenticated;
ALTER TABLE attendances ADD COLUMN telefone text, ADD COLUMN email text, ADD COLUMN cliente_id uuid, ADD COLUMN cliente_convertido_id uuid,
 ADD COLUMN corretor_nome text,ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN status text DEFAULT 'novo',
 ADD COLUMN pipeline_stage text DEFAULT 'primeiro_contato',ADD COLUMN venda_id uuid,ADD COLUMN proximo_retorno timestamptz,
 ADD COLUMN prioridade text,ADD COLUMN observacoes text,ADD COLUMN historico_inicial text,ADD COLUMN origem text,
 ADD COLUMN interesse_descricao text,ADD COLUMN proximo_passo text,ADD COLUMN convertido_em_cliente boolean,ADD COLUMN tipo_imovel text,
 ADD COLUMN contato_preferencial text, ADD COLUMN fonte_prospeccao text, ADD COLUMN bairro_interesse text, ADD COLUMN dormitorios text,
 ADD COLUMN orcamento_min numeric, ADD COLUMN orcamento_max numeric, ADD COLUMN motivo_perda text,ADD COLUMN opened_at timestamptz;
CREATE FUNCTION public.attendance_can_access(uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER AS $$
 SELECT EXISTS(SELECT FROM public.attendances WHERE id=$1
    AND (public.has_role(auth.uid(),'secretaria') OR created_by=auth.uid() OR corretor_id=auth.uid()::text)
    AND public.current_user_has_notification_agency_access(imobiliaria))
$$;
CREATE TABLE attendance_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),attendance_id uuid NOT NULL REFERENCES attendances(id),client_id uuid,
 event_type text NOT NULL,actor_id uuid,actor_name text,description text,previous_value jsonb,new_value jsonb,metadata jsonb DEFAULT '{}',source text,created_at timestamptz DEFAULT now());
ALTER TABLE attendance_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY member ON attendance_history FOR SELECT TO authenticated USING (public.attendance_can_access(attendance_id));
CREATE TABLE attendance_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),attendance_id uuid,broker_id uuid,assigned_at timestamptz DEFAULT clock_timestamp(),
  superseded_at timestamptz,cancelled_at timestamptz,first_opened_at timestamptz);
CREATE FUNCTION assign() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
 BEGIN
 IF tg_op='INSERT' THEN INSERT INTO attendance_history(attendance_id,event_type,actor_id) VALUES(new.id,'criacao',auth.uid()); END IF;
 UPDATE attendance_assignments SET superseded_at=now() WHERE attendance_id=new.id AND superseded_at IS NULL;
 IF new.corretor_id IS NOT NULL THEN
  INSERT INTO attendance_assignments(attendance_id,broker_id,first_opened_at) VALUES(new.id,new.corretor_id::uuid,now());
 END IF;
 RETURN new;
 END
$$;
CREATE TRIGGER assign AFTER INSERT OR UPDATE OF corretor_id ON attendances FOR EACH ROW EXECUTE FUNCTION assign();
CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,tipo text,titulo text,mensagem text,
 link text,category text,entity_type text,entity_id uuid,assignment_id uuid NOT NULL REFERENCES attendance_assignments(id),
 imobiliaria text,actor_id uuid,dedup_key text UNIQUE,metadata jsonb,created_at timestamptz NOT NULL DEFAULT now(),lida boolean NOT NULL DEFAULT false);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY recipient ON notifications FOR SELECT TO authenticated USING (user_id=auth.uid() AND public.current_user_has_notification_agency_access(imobiliaria));
GRANT SELECT ON notifications,attendance_history TO authenticated;
CREATE TABLE suppressed_emails(email text PRIMARY KEY);
CREATE TABLE email_unsubscribe_tokens(email text UNIQUE,token text UNIQUE,used_at timestamptz);
CREATE TABLE email_send_log(message_id text,template_name text,recipient_email text,status text);
CREATE TABLE qa_mail(id bigserial PRIMARY KEY,queue text,body jsonb);
CREATE FUNCTION enqueue_email(queue_name text,payload jsonb) RETURNS bigint LANGUAGE sql AS $$
 INSERT INTO public.qa_mail(queue,body) VALUES($1,$2) RETURNING id
$$;

-- Shape required by the five notification readers. The external push delivery is never installed.
CREATE DOMAIN public.app_role AS text;
ALTER TABLE notifications ADD COLUMN read_at timestamptz;
ALTER TABLE attendance_assignments ADD COLUMN imobiliaria text DEFAULT 'cordial',
 ADD COLUMN response_time_seconds integer, ADD COLUMN status text DEFAULT 'atribuido';
CREATE TABLE qa_push(id uuid PRIMARY KEY);
CREATE FUNCTION public.notifications_enqueue_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
 BEGIN INSERT INTO public.qa_push VALUES(NEW.id); RETURN NEW; END
$$;
CREATE TRIGGER notifications_enqueue_push_trg AFTER INSERT ON public.notifications
 FOR EACH ROW EXECUTE FUNCTION public.notifications_enqueue_push();
