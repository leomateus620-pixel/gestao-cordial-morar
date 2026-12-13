-- Assertions only. Never create test contacts, enqueue mail or attempt a real delivery.
DO $$
DECLARE
 entry regprocedure:='public.attendance_record_contact(jsonb,uuid[],jsonb)'::regprocedure;
 preview regprocedure:='public.attendance_resolve_contact(jsonb)'::regprocedure;
 queue regprocedure:='public.queue_attendance_contact_emails()'::regprocedure;
 gate regprocedure:='public.attendance_contact_email_allowed(uuid,text)'::regprocedure;
BEGIN
 IF NOT EXISTS (SELECT FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
    WHERE p.oid=entry AND p.prosecdef AND r.rolname='attendance_crm_link_writer'
      AND NOT r.rolbypassrls AND NOT r.rolcanlogin)
 OR NOT has_function_privilege('authenticated',entry,'EXECUTE')
 OR NOT has_function_privilege('authenticated',preview,'EXECUTE')
 OR has_function_privilege('anon',entry,'EXECUTE') OR has_function_privilege('anon',preview,'EXECUTE')
 OR has_function_privilege('authenticated','attendance_crm.append_contact(uuid,jsonb,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','attendance_crm.resolve_contact(jsonb,boolean)','EXECUTE')
 OR has_function_privilege('authenticated',queue,'EXECUTE') OR has_function_privilege('authenticated',gate,'EXECUTE')
 OR has_function_privilege('anon',queue,'EXECUTE') OR has_function_privilege('anon',gate,'EXECUTE')
 OR NOT has_function_privilege('service_role',queue,'EXECUTE') OR NOT has_function_privilege('service_role',gate,'EXECUTE')
 OR has_table_privilege('authenticated','attendance_crm.contact_receipts','INSERT,UPDATE,DELETE,SELECT')
 OR has_table_privilege('anon','attendance_crm.contact_receipts','INSERT,UPDATE,DELETE,SELECT')
 OR NOT EXISTS (SELECT FROM pg_class WHERE oid='attendance_crm.contact_receipts'::regclass AND relrowsecurity)
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='attendance_crm' AND tablename='contact_receipts'
     AND permissive='RESTRICTIVE' AND policyname IN ('meta_reviewer_block','atendimentos_viewer_block'))<>2
 OR NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='attendances'
     AND policyname='authenticated_contact_entry' AND permissive='RESTRICTIVE') THEN
   RAISE EXCEPTION 'Verificação de permissões do registro de contato falhou.';
 END IF;
 IF has_function_privilege('anon','attendance_crm.recontact_is_current(uuid,uuid,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','attendance_crm.recontact_is_current(uuid,uuid,text)','EXECUTE')
 OR (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND p.prosecdef AND p.proname IN (
       'list_my_notifications','get_my_notification_summary','get_notification_attendance_statuses',
       'mark_notification_read','mark_all_notifications_read')
       AND p.prosrc LIKE '%attendance_crm.recontact_is_current(n.entity_id,n.assignment_id,n.imobiliaria)%')<>5
 OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.notifications'::regclass
      AND tgname='notifications_enqueue_push_trg' AND pg_get_triggerdef(oid) LIKE '%atendimento_novo_contato%')
 THEN RAISE EXCEPTION 'O acesso às notificações de contato não foi isolado.'; END IF;
 IF attendance_crm.contact_phone('55 99901-0203') IS DISTINCT FROM attendance_crm.contact_phone('+55 (55) 99901-0203')
 OR attendance_crm.contact_phone('55 99901-0203') IS NOT DISTINCT FROM attendance_crm.contact_phone('51 99901-0203')
 OR attendance_crm.contact_phone('99901-0203') IS NOT NULL THEN
   RAISE EXCEPTION 'Verificação da identidade de contato falhou.';
 END IF;
END
$$;
