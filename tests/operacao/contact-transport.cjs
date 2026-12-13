// Playwright is the only HTTP transport. SQL is restricted to this ephemeral PGlite instance.
const { PGlite } = require("@electric-sql/pglite");
const { require: load } = require("tsx/cjs/api");
const { schema, actor, identity, request } = load("../atendimentos/contact-fixture.ts", __filename);

async function install(page, t, flags = {}) {
  const db = new PGlite();
  t.after(() => db.close());
  for (const statement of await schema()) await db.exec(statement);
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await query(sql, args))[0];
  const login = async (n = 1) =>
    db.exec("reset role;set qa.actor_id='" + actor(n) + "';set role authenticated");
  const property = "40000000-0000-4000-8000-000000000000";
  await db.query(
    "insert into properties(id,codigo_cordial,nome_empreendimento) values($1,'1462','Casa Horizonte')",
    [property],
  );
  await login();
  const preview = async (f) =>
    (await one("select attendance_resolve_contact($1::jsonb) answer", [f])).answer;
  async function save(f, ids, cmd) {
    return (
      await one("select attendance_record_contact($1::jsonb,$2::uuid[],$3::jsonb) answer", [
        f,
        ids,
        cmd,
      ])
    ).answer;
  }
  const fields = { ...identity, cliente_nome: "Pessoa de teste", email: "" };
  const { id } = await save(fields, [], request((await preview(fields)).token));
  await db.exec("RESET ROLE");
  await db.query("update attendances set created_at='2026-07-01T12:00:00Z' where id=$1", [id]);
  await db.query(
    "update attendance_history set created_at='2026-07-01T12:00:00Z', actor_name='Gestão',description='Contato encaminhado à equipe comercial.',source='trigger' where attendance_id=$1 and event_type='criacao'",
    [id],
  );
  if (flags.closed)
    await db.query("update attendances set status='perdido',pipeline_stage='perdido' where id=$1", [
      id,
    ]);
  if (flags.multiple)
    await db.query(
      "insert into attendances(created_by,cliente_nome,telefone,corretor_id,corretor_nome,imobiliaria,finalidade,status,pipeline_stage,created_at) select created_by,cliente_nome,telefone,corretor_id,corretor_nome,imobiliaria,finalidade,status,'visita',created_at from attendances where id=$1",
      [id],
    );
  await login();
  const history = async (id) =>
    query(
      `select id,attendance_id "attendanceId",event_type "eventType",description,
    actor_name "actorName",actor_id "actorId",metadata,source,created_at "createdAt"
    from attendance_history where attendance_id=$1 order by created_at desc,id desc`,
      [id],
    );
  const read = () =>
    query(`select a.id,a.cliente_nome "clienteNome",a.telefone,a.email,a.origem,a.contato_preferencial "contatoPreferencial",
   a.fonte_prospeccao "fonteProspeccao",a.imobiliaria,a.corretor_id "corretorId",a.corretor_nome "corretorNome",
   a.finalidade,a.pipeline_stage "pipelineStage",a.status,a.tipo_imovel "tipoImovel",a.prioridade,a.historico_inicial "historicoInicial",
   a.observacoes,a.created_at "criadoEm",a.updated_at "atualizadoEm",a.proximo_retorno "proximoRetorno",
   '{}'::text[] "historico", l.last_contact "ultimoContato",l.contacts "totalNovosContatos"
   from attendances a cross join lateral attendance_card_activity(array[a.id]) l`);
  const errors = [],
    requests = [];
  await page.route("**/qa/contact", async (r) => {
    const { action, value } = JSON.parse(r.request().postData());
    requests.push(action);
    try {
      let result;
      if (action === "list") result = await read();
      else if (action === "brokers")
        result = await query("select * from public.list_assignable_brokers(null)");
      else if (action === "preview") {
        if (flags.fail) {
          flags.fail = false;
          return await r.fulfill({ status: 200, json: null });
        }
        result = await preview(value);
      } else if (action === "record") {
        if (flags.change) {
          flags.change = false;
          await db.query("update attendances set finalidade='aluguel' where id=$1", [id]);
        }
        result = await save(value.p_fields, value.p_interests, value.p_submission);
        if (flags.lost) {
          flags.lost = false;
          return await r.fulfill({ status: 200, json: null });
        }
      } else if (action === "properties")
        result = (await query("select public.attendance_linked_properties($1) item", [value])).map(
          ({ item }) => ({
            ...item,
            property: item.property && { reasons: [], ...item.property, cover: null },
          }),
        );
      else if (action === "history") result = await history(value);
      else if (action === "notification") {
        await login(2);
        result =
          await one(`select id,tipo "type",titulo title,mensagem message,category,link,entity_id "entityId",entity_type "entityType",auth.uid() "userId",created_at "createdAt",imobiliaria agency,actor_id "actorId",lida "read"
         from list_my_notifications() order by created_at desc limit 1`);
      } else throw Error(action);
      await r.fulfill({ json: result ?? null });
    } catch (e) {
      errors.push(String(e));
      await r.fulfill({ status: 400, json: {} });
    }
  });
  return { errors, id, history, read, requests, login };
}
module.exports = { install };
