import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("vínculos atômicos, ranking por modalidade e histórico sob a sessão do corretor", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('qa.actor_id')::uuid $$;
      CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $2=ANY(string_to_array(current_setting('qa.roles'),',')) $$;
      CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'meta_reviewer') $$;
      CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'atendimentos_viewer') $$;
      CREATE FUNCTION public.current_user_has_notification_agency_access(text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='cordial' $$;
      CREATE TABLE public.properties(id uuid PRIMARY KEY, created_at timestamptz DEFAULT now(), providers text[] DEFAULT '{cordial}',
        operacao text DEFAULT 'venda', tipo text DEFAULT 'Casa', cidade text DEFAULT 'Santa Rosa', bairro text DEFAULT 'Centro', uf text DEFAULT 'RS',
        valor_modo text DEFAULT 'fixo', valor numeric DEFAULT 250000, area_principal numeric DEFAULT 120, area_tipo text DEFAULT 'total',
        area_total_unidade text, area_construida_unidade text, area_terreno_unidade text, area_privativa_unidade text, dormitorios int DEFAULT 2, vagas int DEFAULT 1,
        codigo text, codigo_cordial text, codigo_morar text, nome_empreendimento text, seo_titulo text, localizacao_exibida text,
        situacao_rank int DEFAULT 0, is_draft boolean DEFAULT false, removal_state text);
      CREATE VIEW public.properties_catalog WITH(security_invoker=true) AS SELECT * FROM public.properties;
      CREATE TABLE public.property_images(id uuid PRIMARY KEY, property_id uuid, position integer, storage_path text, processed_storage_path text, pending_remote_delete boolean);
      CREATE TABLE public.attendances(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_by uuid, corretor_id text, imovel_id uuid, imovel_ref text, finalidade text, imobiliaria text, cliente_nome text, updated_at timestamptz DEFAULT now());
      ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
      CREATE POLICY member ON public.attendances TO authenticated USING ((created_by=auth.uid() OR corretor_id=auth.uid()::text) AND imobiliaria='cordial');
      GRANT SELECT ON public.properties_catalog, public.properties, public.property_images TO authenticated;
      GRANT SELECT,INSERT,UPDATE ON public.attendances TO authenticated;`);
    await db.exec(
      await readFile(
        new URL(
          "../../drizzle/migrations/0129_attendance_property_alternatives.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const user = randomUUID(),
      broker = randomUUID();
    const [main, ...others] = Array.from({ length: 9 }, () => randomUUID());
    for (const id of [main, ...others])
      await db.query("INSERT INTO properties(id) VALUES ($1)", [id]);
    const rent = randomUUID(),
      wrongBrand = randomUUID(),
      archived = randomUUID(),
      weak = randomUUID(),
      draft = randomUUID();
    await db.query(`INSERT INTO properties(id,operacao) VALUES ($1,'aluguel')`, [rent]);
    await db.query(`INSERT INTO properties(id,providers) VALUES ($1,'{morar}')`, [wrongBrand]);
    await db.query(`INSERT INTO properties(id,situacao_rank) VALUES ($1,2)`, [archived]);
    await db.query(`INSERT INTO properties(id,is_draft) VALUES ($1,true)`, [draft]);
    await db.query(
      `INSERT INTO properties(id,tipo,bairro,valor,area_principal) VALUES ($1,'Loja','Bela Vista',850000,450)`,
      [weak],
    );
    await db.exec(`SET ROLE authenticated; SET qa.actor_id='${user}'; SET qa.roles='corretor'`);
    const cards = async () =>
      (
        await db.query<{ p: { id: string; reasons: string[] } }>(
          `SELECT p FROM attendance_property_similar('ambas','ambos',$1) p`,
          [main],
        )
      ).rows;
    const found = await cards();
    assert.equal(found.length, 5);
    assert.equal(new Set(found.map((r) => r.p.id)).size, 5);
    for (const { p } of found) {
      assert.ok(others.includes(p.id));
      assert.deepEqual(p.reasons, ["Mesmo bairro", "Mesma faixa de valor"]);
    }
    assert.equal(
      (await db.query(`SELECT * FROM attendance_property_search('morar','compra')`)).rows.length,
      0,
    );
    const row = {
      imovel_id: main,
      finalidade: "compra",
      imobiliaria: "cordial",
      cliente_nome: "QA",
      corretor_id: broker,
    };
    const save = async (
      id: string | null,
      fields: Record<string, unknown>,
      expected: string[],
      keep: string[],
      add: string[],
      version: string | null,
    ) =>
      (
        await db.query<{ id: string; v: string }>(
          `SELECT r->>'id' id,r->>'updated_at' v FROM attendance_save_with_properties($1,$2,$3,$4,$5,$6) r`,
          [id, JSON.stringify(fields), expected, keep, add, version],
        )
      ).rows[0];
    for (const bad of [rent, wrongBrand, archived, draft, main])
      await assert.rejects(save(null, row, [], [], [bad], null), /indisponível/);
    assert.equal((await db.query("SELECT * FROM attendances")).rows.length, 0);
    const a = await save(null, row, [], [], others.slice(0, 2), null);
    const links = async () =>
      (
        await db.query<{ l: { linkId: string; property: { id: string } | null } }>(
          "SELECT l FROM attendance_property_links($1) l",
          [a.id],
        )
      ).rows.map((r) => r.l);
    const initial = await links();
    assert.deepEqual(
      initial.map((l) => l.property?.id),
      others.slice(0, 2),
    );
    await db.exec(`SET qa.actor_id='${broker}'`);
    assert.equal((await links()).length, 2);
    await db.exec(`SET qa.actor_id='${randomUUID()}'`);
    assert.equal((await links()).length, 0);
    await db.exec(`SET qa.actor_id='${broker}'; SET qa.roles='admin,meta_reviewer'`);
    assert.equal((await links()).length, 0);
    assert.equal((await cards()).length, 0);
    for (const roles of ["admin,atendimentos_viewer", "financeiro,corretor"]) {
      await db.exec(`SET qa.roles='${roles}'`);
      assert.equal((await links()).length, 0);
      assert.equal((await cards()).length, 0);
    }
    await db.exec(`SET qa.roles='corretor'`);
    const ids = initial.map((l) => l.linkId);
    await assert.rejects(save(a.id, { imovel_id: others[2] }, ids, ids, [], a.v), /Confirme/);
    await assert.rejects(
      save(a.id, { cliente_nome: "atualizado" }, ids, [], [rent], a.v),
      /indisponível/,
    );
    assert.equal((await links()).length, 2);
    await save(a.id, { cliente_nome: "atualizado" }, ids, [ids[0]], [], a.v);
    await assert.rejects(save(a.id, { cliente_nome: "obsoleto" }, ids, [], [], a.v), /mudou/);
    await db.exec("RESET ROLE");
    await db.query("UPDATE properties SET situacao_rank=1 WHERE id=$1", [others[0]]);
    await db.exec("SET ROLE authenticated");
    assert.deepEqual(await links(), [{ linkId: ids[0], property: null }]);
    await db.exec("RESET ROLE");
    await db.query("DELETE FROM properties WHERE id=$1", [others[0]]);
    await db.exec("SET ROLE authenticated");
    assert.deepEqual(await links(), [{ linkId: ids[0], property: null }]);
    await save(a.id, { imovel_id: others[2] }, [ids[0]], [], [others[3]], a.v);
    assert.equal((await links())[0].property?.id, others[3]);
    await db.exec("RESET ROLE; SET ROLE anon");
    await assert.rejects(cards(), /permission denied/);
  } finally {
    await db.close();
  }
});
