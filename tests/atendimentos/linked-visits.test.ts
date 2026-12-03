import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("Visita confirma vínculo, etapa e efeitos uma vez, com as permissões do CRM e da Agenda", async () => {
  const db = new PGlite();
  const actor = randomUUID();
  const broker = randomUUID();
  const id = randomUUID();
  const legacy = randomUUID();
  const reuse = randomUUID();
  const hidden = randomUUID();
  const other = randomUUID();
  const property = randomUUID();
  const client = randomUUID();
  const baseVersion = "2026-12-01T18:00:00Z";
  const start = new Date(Date.now() + 86400_000).toISOString();
  const next = new Date(Date.parse(start) + 3600_000).toISOString();
  const first = randomUUID();
  const request = randomUUID();
  try {
    await db.exec(`
      CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('qa.actor',true),'')::uuid $$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce($2=ANY(string_to_array(current_setting('qa.roles',true),',')),false) $$;
      CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'meta_reviewer') $$;
      CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'atendimentos_viewer') $$;
      CREATE FUNCTION public.current_user_has_notification_agency_access(text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IN ('cordial','ambas') $$;
      CREATE SCHEMA attendance_crm; GRANT USAGE ON SCHEMA attendance_crm TO authenticated,service_role;
      CREATE TYPE public.pipeline_stage AS ENUM ('primeiro_contato','visita','fechamento','em_espera');
      CREATE TYPE public.agenda_imobiliaria AS ENUM ('cordial','morar','ambas');
      CREATE TYPE public.agenda_tipo AS ENUM ('visita','retorno');
      CREATE TYPE public.agenda_status AS ENUM ('agendado','confirmado','reagendado','em_andamento','concluido','cancelado');
      CREATE TYPE public.agenda_prioridade AS ENUM ('media','urgente');
      CREATE TABLE public.attendances(
        id uuid PRIMARY KEY, created_by uuid NOT NULL, corretor_id text, imobiliaria text NOT NULL DEFAULT 'cordial',
        corretor_nome text, cliente_nome text NOT NULL DEFAULT 'Contato de teste', cliente_id uuid, cliente_convertido_id uuid,
        imovel_id uuid, imovel_ref text, imovel_descricao text, prioridade text DEFAULT 'media', motivo_perda text,
        status text NOT NULL DEFAULT 'novo', pipeline_stage public.pipeline_stage NOT NULL DEFAULT 'primeiro_contato',
        proximo_retorno timestamptz, proximo_passo text, updated_at timestamptz NOT NULL DEFAULT '${baseVersion}');
      ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
      CREATE POLICY member ON public.attendances TO authenticated
        USING (public.current_user_has_notification_agency_access(imobiliaria)
          AND (created_by=auth.uid() OR corretor_id=auth.uid()::text OR public.has_role(auth.uid(),'admin')));
      CREATE POLICY deny_meta ON public.attendances AS RESTRICTIVE TO authenticated USING (NOT public.is_meta_reviewer());
      CREATE POLICY deny_viewer ON public.attendances AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT public.is_atendimentos_viewer());
      GRANT SELECT,UPDATE,INSERT ON public.attendances TO authenticated;
      CREATE TABLE public.agenda_events(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), atendimento_id text, created_by uuid, owner_user_id uuid, cliente_id text, cliente_nome text,
        imovel_id text, imovel_descricao text, tipo public.agenda_tipo NOT NULL DEFAULT 'visita',
        status public.agenda_status NOT NULL DEFAULT 'agendado', imobiliaria public.agenda_imobiliaria NOT NULL DEFAULT 'cordial',
        inicio timestamptz NOT NULL, fim timestamptz, duracao_min integer, prioridade public.agenda_prioridade,
        titulo text, descricao text, observacoes text, local text, deleted_at timestamptz, responsavel_nome text,
        dia_inteiro boolean, repeticao text, google_calendar_sync_status text);
      ALTER TABLE public.agenda_events ENABLE ROW LEVEL SECURITY;
      CREATE POLICY visible ON public.agenda_events FOR SELECT TO authenticated USING (
        public.current_user_has_notification_agency_access(imobiliaria::text)
        AND (created_by=auth.uid() OR owner_user_id=auth.uid() OR public.has_role(auth.uid(),'admin')));
      CREATE POLICY member_edit ON public.agenda_events FOR UPDATE TO authenticated USING (
        public.current_user_has_notification_agency_access(imobiliaria::text)
        AND (created_by=auth.uid() OR owner_user_id=auth.uid() OR public.has_role(auth.uid(),'admin')));
      CREATE POLICY create_agenda ON public.agenda_events FOR INSERT TO authenticated WITH CHECK (
        created_by=auth.uid() AND public.current_user_has_notification_agency_access(imobiliaria::text));
      CREATE POLICY deny_agenda ON public.agenda_events AS RESTRICTIVE TO authenticated
        USING (NOT public.is_atendimentos_viewer() AND NOT public.is_meta_reviewer());
      GRANT SELECT,INSERT,UPDATE ON public.agenda_events TO authenticated;
      CREATE TABLE public.agenda_event_reminders(event_id uuid REFERENCES public.agenda_events, tipo text, antecedencia_min int, ativo boolean, canal_futuro boolean);
      CREATE TABLE public.agenda_google_sync_queue(event_id uuid PRIMARY KEY REFERENCES public.agenda_events);
      CREATE FUNCTION public.touch_and_check() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF current_setting('qa.fail_update',true)='yes' THEN RAISE EXCEPTION 'Falha simulada na gravação do CRM'; END IF;
        NEW.updated_at := clock_timestamp(); RETURN NEW;
      END
      $$;
      CREATE TRIGGER z_touch BEFORE UPDATE ON public.attendances FOR EACH ROW EXECUTE FUNCTION public.touch_and_check();
    `);
    const reminders = await readFile(
      new URL(
        "../../supabase/migrations/20260721143612_b452eee2-090f-4c51-9fe7-cc2be22ddb41.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(
      reminders.slice(
        reminders.indexOf("CREATE OR REPLACE FUNCTION public.agenda_events_default_reminders"),
        reminders.indexOf("-- 4. Backfill"),
      ),
    );
    await db.exec(
      await readFile(
        new URL("../../drizzle/migrations/0132_attendance_linked_visits.sql", import.meta.url),
        "utf8",
      ),
    );

    for (const attendance of [id, legacy, reuse, hidden, other]) {
      await db.query(
        "INSERT INTO attendances(id,created_by,corretor_id,cliente_id,imovel_id) VALUES ($1,$2,$3,$4,$5)",
        [attendance, actor, broker, client, property],
      );
    }
    // Data from before the rule, including a prospect with no visit and visits
    // that cannot qualify for reuse.
    await db.exec("ALTER TABLE attendances DISABLE TRIGGER attendance_require_visit");
    await db.query("UPDATE attendances SET pipeline_stage='visita' WHERE id=$1", [legacy]);
    await db.exec("ALTER TABLE attendances ENABLE TRIGGER attendance_require_visit");
    await db.query(
      `INSERT INTO agenda_events(id,atendimento_id,created_by,imobiliaria,inicio,local,status,tipo,deleted_at)
       VALUES ($1,$2,$3,'ambas',$4,'Plantão','confirmado','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$5,null,'reagendado','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',now()-interval '1 day',null,'agendado','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$4,null,'cancelado','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$4,null,'concluido','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$4,null,'em_andamento','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$4,null,'agendado','retorno',null),
              (gen_random_uuid(),$2,$3,'morar',$4,null,'agendado','visita',null),
              (gen_random_uuid(),$2,$3,'cordial',$4,null,'agendado','visita',now()),
              (gen_random_uuid(),$6,$7,'cordial',$4,null,'agendado','visita',null)`,
      [first, reuse, actor, start, next, hidden, broker],
    );
    await db.query(
      "INSERT INTO agenda_events(atendimento_id,titulo,created_by,inicio) VALUES ($1,'Contato de teste',$2,$3)",
      [other, actor, start],
    );
    await db.exec(`SET ROLE authenticated; SET qa.actor='${actor}'; SET qa.roles='corretor'`);

    const schedule = (attendance: string, key = request, time = start, version = baseVersion) =>
      db.query<{ event_id: string; created: boolean }>(
        "SELECT * FROM attendance_schedule_visit($1,$2,NULL,$3,$4,45,'Imóvel','Observação')",
        [attendance, version, key, time],
      );
    const lookup = (attendance: string) =>
      db.query<{ event_id: string; local: string }>(
        "SELECT * FROM attendance_upcoming_visits(ARRAY[$1::uuid])",
        [attendance],
      );
    const stage = async (attendance: string) =>
      (
        await db.query<{ pipeline_stage: string }>(
          "SELECT pipeline_stage FROM attendances WHERE id=$1",
          [attendance],
        )
      ).rows[0]?.pipeline_stage;

    assert.equal((await lookup(legacy)).rows.length, 0);
    assert.equal((await lookup(id)).rows.length, 0);
    assert.equal((await lookup(reuse)).rows[0]?.event_id, first);
    assert.equal((await lookup(reuse)).rows[0]?.local, "Plantão");
    assert.equal((await lookup(hidden)).rows.length, 0);
    await assert.rejects(
      db.query("UPDATE attendances SET pipeline_stage='visita' WHERE id=$1", [id]),
      /Agende uma visita/,
    );
    await assert.rejects(
      db.query("UPDATE attendances SET status='visita_agendada' WHERE id=$1", [id]),
      /Agende uma visita/,
    );
    await assert.rejects(schedule(hidden, randomUUID()), /Já existe uma visita vinculada/);
    await assert.rejects(schedule(id, randomUUID(), "2026-01-01T12:00:00Z"), /horário futuros/);
    await db.exec("SET qa.fail_update='yes'");
    await assert.rejects(schedule(id), /Falha simulada/);
    assert.equal(await stage(id), "primeiro_contato");
    assert.equal((await lookup(id)).rows.length, 0);
    await db.exec("SET qa.fail_update='no'; SET qa.roles='admin,atendimentos_viewer'");
    await assert.rejects(schedule(id), /permissão/);
    await db.exec("SET qa.roles='admin,meta_reviewer'");
    await assert.rejects(schedule(id), /permissão/);
    await db.exec("SET qa.roles='corretor'");

    const [created, retried, secondTab] = await Promise.allSettled([
      schedule(id),
      schedule(id),
      schedule(id, randomUUID(), next),
    ]);
    assert.equal(created.status, "fulfilled");
    assert.equal(retried.status, "fulfilled");
    assert.equal(secondTab.status, "rejected");
    if (created.status !== "fulfilled" || retried.status !== "fulfilled")
      throw new Error("Agendamento ausente");
    const eventId = created.value.rows[0].event_id;
    assert.deepEqual(
      retried.value.rows.map((r) => [r.event_id, r.created]),
      [[eventId, false]],
    );
    assert.equal(await stage(id), "visita");
    const visit = await lookup(id);
    assert.equal(visit.rows[0]?.event_id, eventId);
    const reused = await db.query<{ event_id: string; created: boolean }>(
      "SELECT * FROM attendance_schedule_visit($1,$2,$3,NULL,$4,NULL,'Plantão')",
      [reuse, baseVersion, first, start],
    );
    assert.deepEqual(
      reused.rows.map((r) => [r.event_id, r.created]),
      [[first, false]],
    );
    assert.equal(await stage(reuse), "visita");
    const legacyVersion = await db.query<{ updated_at: Date }>(
      "SELECT updated_at FROM attendances WHERE id=$1",
      [legacy],
    );
    const dateText = await db.query<{ version: string }>(
      "SELECT updated_at::text AS version FROM attendances WHERE id=$1",
      [legacy],
    );
    assert.ok(legacyVersion.rows[0]?.updated_at);
    await schedule(legacy, randomUUID(), next, dateText.rows[0].version);
    assert.equal(await stage(legacy), "visita");

    await db.exec("RESET ROLE");
    const saved = await db.query(
      `SELECT e.atendimento_id,e.imobiliaria,e.owner_user_id,e.duracao_min,e.cliente_id,e.imovel_id,
        e.inicio=a.proximo_retorno as consistent,a.status,e.google_calendar_sync_status,
        (SELECT count(*)::int FROM agenda_events WHERE atendimento_id=e.atendimento_id) AS event_count,
        (SELECT count(*)::int FROM agenda_google_sync_queue WHERE event_id=e.id) AS queued,
        (SELECT count(*)::int FROM agenda_event_reminders WHERE event_id=e.id AND tipo='interno') AS reminders
       FROM agenda_events e JOIN attendances a ON a.id::text=e.atendimento_id WHERE e.id=$1`,
      [eventId],
    );
    assert.deepEqual(saved.rows[0], {
      atendimento_id: id,
      imobiliaria: "cordial",
      owner_user_id: broker,
      duracao_min: 45,
      cliente_id: client,
      imovel_id: property,
      consistent: true,
      status: "visita_agendada",
      google_calendar_sync_status: "nao_sincronizado",
      event_count: 1,
      queued: 1,
      reminders: 3,
    });
    await db.query("UPDATE agenda_events SET status='cancelado' WHERE id=$1", [eventId]);
    await db.exec("SET ROLE authenticated");
    assert.equal((await lookup(id)).rows.length, 0);
    await assert.rejects(schedule(id), /mudou/);
    assert.equal(await stage(id), "visita");
    await db.query("UPDATE attendances SET pipeline_stage='fechamento' WHERE id=$1", [id]);
    assert.equal(await stage(id), "fechamento");
  } finally {
    await db.close();
  }
});
