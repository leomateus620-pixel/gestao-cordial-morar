import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const setup = `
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

const migration = (file: string) =>
  readFile(new URL(`../../drizzle/migrations/${file}`, import.meta.url), "utf8");

type ResultCard = { id: string; code: string; codeBrand: string; matchedCode?: string; matchedBrand?: string; title?: string };
type Link = { linkId: string; role: string; property: ResultCard | null };
type Picked = { linkId: string } | { propertyId: string };
const pick = (...ids: string[]): Picked[] => ids.map((propertyId) => ({ propertyId }));
const keep = (links: Link[]): Picked[] => links.map(({ linkId }) => ({ linkId }));

test("ranking e aliases de marca no CRM, com as mesmas restrições do catálogo", async () => {
  const db = new PGlite();
  try {
    await db.exec(setup);
    await db.exec(await migration("0129_attendance_property_alternatives.sql"));
    const shared = randomUUID(), rental = randomUUID(), collision = randomUUID(), exclusive = randomUUID();
    await db.query(
      `INSERT INTO properties(id,carteira,providers,codigo_cordial,codigo_morar,codigo,referencia,seo_titulo,created_at) VALUES
        ($1,'cordial','{cordial,morar}','1462','3458','GC-3458','Referência 3458','Casa referência 3458','2026-09-02'),
        ($2,'cordial','{cordial}','3458',NULL,NULL,NULL,NULL,'2026-09-03'),
        ($3,'morar','{morar}',NULL,'7754',NULL,NULL,NULL,'2026-09-03')`,
      [shared, collision, exclusive],
    );
    await db.query(`INSERT INTO properties(id,operacao,providers,codigo_cordial,codigo_morar,referencia)
      VALUES ($1,'aluguel','{cordial,morar}','1455','3451','LC-90811')`, [rental]);
    await db.exec(`INSERT INTO properties(id,codigo_cordial,created_at)
      SELECT gen_random_uuid(),'34580'||n,'2026-12-01'::timestamptz FROM generate_series(1,30) n`);
    await db.exec(await migration("0134_attendance_linked_properties.sql"));
    await db.exec(`SET ROLE authenticated; SET qa.actor_id='${randomUUID()}'; SET qa.roles='secretaria,corretor'; SET qa.agencies='cordial,morar'`);
    const search = async (term: string, agency = "cordial", purpose = "compra", offset = 0) =>
      (await db.query<{ p: ResultCard }>("SELECT p FROM attendance_property_search_page($1,$2,$3,$4) p",
        [agency,purpose,term,offset])).rows.map(({ p }) => p);
    const exact = await search(" Cód. 3458 ");
    assert.deepEqual(exact.slice(0,2).map((p) => p.id), [collision, shared]);
    assert.equal(exact.filter((r) => r.id===shared).length, 1);
    const alias = exact[1];
    assert.deepEqual([alias.code,alias.codeBrand,alias.matchedCode,alias.matchedBrand], ["1462","cordial","3458","morar"]);
    assert.ok((await search("3458","cordial","compra",24)).every((r) => r.id !== shared && r.id !== collision));
    assert.equal((await search("1462"))[0]?.id, shared);
    assert.equal((await search("3458","morar"))[0]?.code, "3458");
    assert.equal((await search("1462","ambas"))[0]?.id, shared);
    assert.equal((await search("3451","cordial","aluguel"))[0]?.id, rental);
    assert.equal((await search("lc-90811","cordial","ambos"))[0]?.id, rental);
    assert.equal((await search("centro","cordial","aluguel"))[0]?.id, rental);
    assert.equal((await search("3451","cordial","compra")).length, 0);
    assert.equal((await search("03458")).length, 0);
    assert.equal((await search("7754","cordial")).length, 0);
    await db.exec("SET qa.agencies='cordial'");
    assert.ok((await search("3458")).every((r) => r.id!==shared));
    assert.equal((await search("GC-3458")).length, 0);
    assert.equal((await search("Referência 3458")).length, 0);
    assert.equal((await search("1462"))[0]?.id, shared);
    assert.notEqual((await search("1462"))[0]?.title, "Casa referência 3458");
    assert.equal((await search("1462","morar")).length, 0);
    assert.equal((await search("7754","ambas")).length, 0);
    await db.exec("SET qa.roles='admin,meta_reviewer'");
    assert.equal((await search("1462")).length, 0);
    await db.exec("SET qa.roles='admin,atendimentos_viewer'");
    assert.equal((await search("1462")).length, 0);
  } finally {
    await db.close();
  }
});

test("lista persistida e principal são atômicos, com legado, RLS e compatibilidade da publicação", async () => {
  const db = new PGlite();
  try {
    await db.exec(setup);
    await db.exec(await migration("0129_attendance_property_alternatives.sql"));
    const user = randomUUID(), broker = randomUUID(), legacy = randomUUID(), rental = randomUUID();
    const p = Array.from({ length: 10 }, () => randomUUID());
    for (const [i,id] of p.entries()) {
      await db.query("INSERT INTO properties(id,codigo_cordial) VALUES ($1,$2)", [id, String(1400+i)]);
    }
    await db.query("INSERT INTO properties(id,operacao,providers,codigo_cordial,codigo_morar) VALUES ($1,'aluguel','{cordial,morar}','1460','3460')", [rental]);
    await db.query("INSERT INTO attendances(id,created_by,corretor_id,imovel_id,imovel_ref,imovel_codigo) VALUES ($1,$2,$3,$4,$4::uuid::text,'1400')", [legacy,user,broker,p[0]]);
    for (let i=1; i<6; i++) {
      await db.query("INSERT INTO attendance_crm.alternatives(attendance_id,property_id,position) VALUES ($1,$2,$3)",[legacy,p[i],i]);
    }
    await db.exec(await migration("0134_attendance_linked_properties.sql"));
    await db.exec(`SET ROLE authenticated; SET qa.actor_id='${user}'; SET qa.roles='secretaria'; SET qa.agencies='cordial,morar'`);

    const links = async (id: string) =>
      (await db.query<{ l: Link }>("SELECT l FROM attendance_linked_properties($1) l",[id])).rows.map(({l}) => l);
    const version = async (id: string) =>
      (await db.query<{ v: string }>("SELECT updated_at::text v FROM attendances WHERE id=$1",[id])).rows[0].v;
    const save = async (id: string | null, fields: Record<string, unknown>, expected: Link[], order: Picked[], v?: string | null) =>
      (await db.query<{ r: Record<string, string> }>("SELECT attendance_save_with_linked_properties($1,$2,$3,$4,$5) r",
        [id,JSON.stringify(fields),expected.map(l=>l.linkId),JSON.stringify(order),v ?? (id ? await version(id) : null)])).rows[0].r;
    const ids = (rows: Link[]) => rows.map((r) => r.property?.id);
    const fields = { cliente_nome:"Teste de vínculos",corretor_id:broker,imobiliaria:"cordial",finalidade:"compra" };
    const history = await links(legacy);
    assert.deepEqual(ids(history),p.slice(0,6));
    assert.equal(history[0].role,"principal");
    await save(legacy,{cliente_nome:"Histórico"},history,keep(history));
    assert.equal((await links(legacy)).length,6);
    await assert.rejects(save(legacy,{},history,[...keep(history.slice(0,5)),...pick(p[6])]), /até cinco/);
    await save(legacy,{},history,keep(history.slice(0,5)));
    assert.deepEqual(ids(await links(legacy)),p.slice(0,5));

    await assert.rejects(save(null,fields,[],pick(p[0],p[0])),/duas vezes/);
    await assert.rejects(save(null,fields,[],pick(...p.slice(0,6))),/até cinco/);
    const created = await save(null,fields,[],pick(p[0],p[1]));
    assert.deepEqual([created.imovel_id,created.imovel_ref,created.imovel_codigo],[p[0],p[0],"1400"]);
    const a = created.id;
    const initial = await links(a);
    const before = await version(a);
    await save(a,{},initial,[...keep(initial),...pick(p[2])],before);
    await assert.rejects(save(a,{},initial,[...keep(initial),...pick(p[3])],before),/mudou/);
    const three = await links(a);
    assert.deepEqual(ids(three),p.slice(0,3));
    const selected = [p[0],p[1],p[2],p[3],p[4]];
    const suggestions = (await db.query<{ s: ResultCard }>(
      "SELECT s FROM attendance_property_similar('cordial','compra',$1,$2) s",[p[2],selected])).rows;
    assert.equal(suggestions.length,5);
    assert.ok(suggestions.every(({s}) => !selected.includes(s.id) && s.id!==rental));

    const promoted = await save(a,{},three,[...keep([three[2],three[0],three[1]]),...pick(p[3],p[4])]);
    assert.deepEqual([promoted.imovel_id,promoted.imovel_codigo],[p[2],"1402"]);
    const five = await links(a);
    assert.deepEqual(ids(five),[p[2],p[0],p[1],p[3],p[4]]);
    await assert.rejects(save(a,{cliente_nome:"Falhou"},five,[...keep(five),...pick(p[5])]),/até cinco/);
    await assert.rejects(save(a,{finalidade:"aluguel"},five,keep(five)),/incompatíveis/);
    assert.deepEqual(ids(await links(a)),ids(five));
    assert.equal((await db.query<{ cliente_nome: string }>("SELECT cliente_nome FROM attendances WHERE id=$1",[a])).rows[0].cliente_nome,fields.cliente_nome);
    const promotedNext = await save(a,{},five,keep(five.slice(1)));
    assert.equal(promotedNext.imovel_id,p[0]);
    const beforeRent = await links(a);
    const allowed = await db.query("SELECT * FROM attendance_check_linked_properties($1,'morar','aluguel',$2)",[a,JSON.stringify([...keep(beforeRent),...pick(rental)])]);
    assert.equal(allowed.rows.length,1);
    await save(a,{imobiliaria:"morar",finalidade:"aluguel"},beforeRent,pick(rental));
    const afterRent = await links(a);
    assert.equal(afterRent[0]?.property?.code,"3460");
    const empty = await save(a,{},afterRent,[]);
    assert.equal(empty.imovel_id,null);
    assert.equal(empty.imovel_codigo,null);
    assert.deepEqual(await links(a),[]);

    await db.exec(`SET qa.actor_id='${broker}'; SET qa.roles='corretor'`);
    assert.equal((await links(legacy)).length,5);
    await db.exec(`SET qa.actor_id='${randomUUID()}'`);
    assert.deepEqual(await links(legacy),[]);
    await assert.rejects(save(legacy,{},[],[],before), /privilege/i);
    await db.exec(`SET qa.actor_id='${user}'; SET qa.roles='admin,meta_reviewer'`);
    assert.deepEqual(await links(legacy),[]);
    await db.exec("SET qa.roles='admin,atendimentos_viewer'");
    assert.deepEqual(await links(legacy),[]);
    await db.exec("SET qa.roles='secretaria'");
    await assert.rejects(db.query("SELECT * FROM attendance_crm.property_links"), /permission denied/);

    // The UI already in production can still read and write the old alternatives API.
    const old = (await db.query<{ r: Record<string,string> }>(
      "SELECT attendance_save_with_properties(NULL,$1,'{}','{}',$2,NULL) r",
      [JSON.stringify({...fields,imovel_id:p[0]}),[p[1]]])).rows[0].r;
    assert.equal((await db.query("SELECT * FROM attendance_property_links($1)",[old.id])).rows.length,1);
    await assert.rejects(db.query("INSERT INTO attendances(created_by,imovel_id) VALUES ($1,$2)",[user,rental]), /indisponível/);
    const mirrored = (await db.query<{id:string; imovel_codigo:string}>(
      "INSERT INTO attendances(created_by,imovel_id,imovel_codigo) VALUES ($1,$2,'untrusted') RETURNING id,imovel_codigo",
      [user,p[2]])).rows[0];
    assert.equal(mirrored.imovel_codigo,"1402");
    assert.equal((await links(mirrored.id))[0]?.role,"principal");
    await assert.rejects(db.query("UPDATE attendances SET imovel_id=$1 WHERE id=$2",[rental,mirrored.id]), /indisponível/);
  } finally {
    await db.close();
  }
});
