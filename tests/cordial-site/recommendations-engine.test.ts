import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SiteBrand } from "../../src/lib/cordial-site/brand";
import type { PublicProperty, SiteSearch } from "../../src/lib/cordial-site/contract";
import { SITE_PUBLIC_HOSTS } from "../../src/lib/cordial-site/domains";
import { recommendationRelease } from "../../src/lib/cordial-site/recommendations-config.server";
import { handleSiteRequest } from "../../src/lib/cordial-site/http.server";
import type {
  RecommendationIntent,
  RecommendationResult,
} from "../../src/lib/cordial-site/recommendations";
import {
  distinctSignals,
  eligible,
  matchesCriteria,
  rankCandidates,
  resolveIntent,
} from "../../src/lib/cordial-site/recommendations-engine";
import {
  rankingInput,
  validateRanking,
} from "../../src/lib/cordial-site/recommendations-model.server";
import { morarDatabase } from "../morar-site/database";

const budget = { finalidade: "venda", tipo: "Casa", precoMin: 200000, precoMax: 300000 } as const;

test("piloto limitado a 10% por domínio, com reversão por marca e por recurso", (t) => {
  const previous = process.env;
  process.env = {};
  t.after(() => {
    process.env = previous;
  });
  for (const brand of ["cordial", "morar"] as const) {
    const other = brand === "cordial" ? "morar" : "cordial";
    const origin = "https://" + SITE_PUBLIC_HOSTS[brand];
    const key = brand.toUpperCase() + "_SITE_RECOMMENDATIONS_";
    const off = { percent: 0, ai: false };
    const enabled = { percent: 10, ai: true };
    assert.deepEqual(recommendationRelease(brand, origin), enabled);
    assert.deepEqual(recommendationRelease(other, origin), off);
    assert.deepEqual(recommendationRelease(brand), off);
    assert.deepEqual(recommendationRelease(brand, "https://preview.lovable.app"), off);
    process.env[key + "PERCENT"] = "100";
    assert.deepEqual(recommendationRelease(brand, origin), enabled);
    process.env[key + "AI"] = "false";
    assert.deepEqual(recommendationRelease(brand, origin), { percent: 10, ai: false });
    process.env[key + "AUTO"] = "false";
    assert.deepEqual(recommendationRelease(brand, origin), off);
    assert.deepEqual(recommendationRelease(other, "https://" + SITE_PUBLIC_HOSTS[other]), enabled);
    process.env = {};
  }
});

function property(overrides: Partial<PublicProperty> = {}): PublicProperty {
  return {
    id: randomUUID(),
    operation: "venda",
    type: "Casa",
    priceMode: "fixo",
    price: 250000,
    reference: "COD-3458",
    city: "Santa Rosa",
    district: "Centro",
    state: "RS",
    address: null,
    bedrooms: 2,
    bathrooms: 1,
    suites: 0,
    parking: 1,
    areas: { util: 60, construida: 70, total: 100, terreno: null },
    furnished: false,
    exchange: null,
    financing: true,
    stage: "Pronto",
    featured: false,
    publishedAt: "2026-09-01",
    description: "Texto livre de exemplo",
    features: [],
    cover: { id: randomUUID(), version: "a".repeat(32), width: 600, height: 400, position: 0 },
    photoCount: 1,
    ...overrides,
  };
}
function intent(
  filters: Partial<SiteSearch> = {},
  rows: PublicProperty[] = [],
): RecommendationIntent {
  return {
    filters,
    version: randomUUID(),
    signals: rows.map(({ id }) => ({ id, kind: "detail" })),
  };
}

test("Casa 200–300 mil: limites inclusivos, sem consulta, duplicação, foto ausente ou ficha atual", () => {
  const a = property({ price: 200000 }),
    b = property({ price: 300000 }),
    c = property();
  const rows = [
    a,
    { ...a },
    b,
    c,
    property({ price: 199999.99 }),
    property({ price: 300000.01 }),
    property({ price: 1000000 }),
    property({ type: "Terreno" }),
    property({ type: "Apartamento" }),
    property({ operation: "aluguel" }),
    property({ priceMode: "consulte", price: null }),
    property({ cover: null }),
  ];
  const resolved = resolveIntent(intent(budget, rows), rows, 1.3)!;
  assert.equal(resolved.profile.inferredBudget, false);
  assert.deepEqual(eligible(rows, resolved.profile, c.id), [a, b]);
  assert.deepEqual(eligible([a], resolved.profile), [a]);
  assert.deepEqual(eligible([c], resolved.profile, c.id), []);
});

test("Apartamento de aluguel nunca inclui venda no mesmo bairro. Um preço não vira orçamento", () => {
  const rental = property({ type: "Apartamento", operation: "aluguel", price: 1500 });
  const filters = { tipo: "Apartamento", finalidade: "aluguel" } as const;
  assert.equal(resolveIntent(intent(filters, [rental]), [rental], 1.3), undefined);
  const resolved = resolveIntent(intent({ ...filters, precoMax: 1800 }, [rental]), [rental], 1.3)!;
  assert.equal(resolved.profile.filters.precoMax, 1800);
  assert.deepEqual(
    eligible(
      [
        property({ type: "Apartamento" }),
        rental,
        property({ type: "Apartamento", operation: "aluguel", priceMode: "consulte", price: null }),
      ],
      resolved.profile,
    ),
    [rental],
  );
});

test("Sinais distintos, conflitos e intervalo conservador dependem da força e coerência", () => {
  const a = property(),
    b = property({ price: 270000 }),
    c = property({ price: 265000 });
  const signals: RecommendationIntent["signals"] = [
    { id: a.id, kind: "view" },
    { id: a.id, kind: "favorite" },
    { id: a.id, kind: "detail" },
  ];
  assert.deepEqual(distinctSignals(signals), [{ id: a.id, kind: "favorite" }]);
  assert.equal(resolveIntent({ ...intent(), signals }, [a], 1.3), undefined);
  for (const other of [
    property({ type: "Apartamento" }),
    property({ operation: "aluguel" }),
    property({ price: 1000000 }),
  ]) {
    const rows = [a, b, other];
    assert.equal(resolveIntent(intent({}, rows), rows, 1.3), undefined);
  }
  const views = (rows: PublicProperty[]) =>
    resolveIntent(
      { ...intent(), signals: rows.map(({ id }) => ({ id, kind: "view" })) },
      rows,
      1.3,
    );
  assert.equal(views([a, b]), undefined);
  assert.equal(views([a, b, c]), undefined);
  const resolved = resolveIntent(intent({}, [a, b, c]), [a, b, c], 1.3)!;
  assert.equal(resolved.profile.inferredBudget, true);
  assert.equal(resolved.profile.filters.precoMin, 237500);
  assert.equal(resolved.profile.filters.precoMax, 283500);
  for (const min of [100000, 245000]) {
    const partial = resolveIntent(intent({ precoMin: min }, [a, b]), [a, b], 1.3)!;
    assert.equal(partial.profile.filters.precoMin, Math.max(237500, min));
    assert.equal(partial.profile.filters.precoMax, 283500);
  }
  assert.equal(resolved.profile.filters.bairro, undefined);
  assert.equal(resolved.preferences.district?.value, "Centro");
  assert.equal(resolved.preferences.bedrooms?.value, 2);
  assert.equal(resolved.preferences.area?.kind, "construida");
  assert.deepEqual(eligible([a, property({ price: 284000 })], resolved.profile), [a]);
  assert.equal(resolveIntent(intent({}, [a, b]), [a, b], 1.05), undefined);
  const expensive = property({ price: 1000000 });
  const declared = resolveIntent(intent(budget, [expensive]), [expensive], 1.3)!;
  assert.equal(declared.profile.filters.precoMax, 300000);
  assert.equal(declared.evidence.length, 0);
});

test("Revalidação respeita área, contagem, nulos e todas as escolhas avançadas", () => {
  const p = property();
  assert.ok(
    matchesCriteria(p, {
      dormitorios: 1,
      areaTipo: "util",
      areaMin: 60,
      areaMax: 60,
      mobiliado: "nao",
      financiamento: "sim",
      fotos: "sim",
      suites: 0,
    }),
  );
  for (const filter of [
    { areaTipo: "util", areaMin: 75 },
    { areaTipo: "total", areaMax: 60 },
    { areaTipo: "terreno", areaMin: 0 },
    { dormitorios: 1, contagem: "exata" },
    { banheiros: 2 },
    { suites: 1 },
    { vagas: 2 },
    { mobiliado: "sim" },
    { financiamento: "nao" },
    { permuta: "nao" },
    { destaque: "sim" },
    { fotos: "nao" },
    { estagio: "Outro" },
    { cidade: "Outra" },
    { bairro: "Outro" },
    { q: "teste" },
    { referencia: "3458" },
  ] as const)
    assert.equal(matchesCriteria(p, filter), false, JSON.stringify(filter));
});

test("O modelo vê apenas atributos estruturados e devolve permutação fechada com motivo comprovável", () => {
  const p = property(),
    q = property();
  const resolved = resolveIntent(intent(budget, [p]), [p], 1.3)!;
  const ranked = rankCandidates(
    [p, q],
    resolved,
    new Map([
      [p.id, 10],
      [q.id, 10],
    ]),
  );
  const input = JSON.stringify(rankingInput(ranked, resolved));
  for (const text of [
    p.id,
    q.id,
    p.reference,
    p.description,
    p.city!,
    p.district!,
    String(p.price),
  ])
    assert.ok(!input.includes(text));
  const one = { id: 1, reason: "budget" },
    two = { id: 2, reason: "type" };
  assert.deepEqual(validateRanking({ order: [two, one] }, ranked), [p.id, q.id]);
  for (const order of [
    [one],
    [one, one],
    [one, { id: 3, reason: "type" }],
    [one, { id: 2, reason: "area" }],
    [one, { ...two, prose: "inventada" }],
  ]) {
    assert.throws(() => validateRanking({ order }, ranked));
  }
});

async function post(brand: SiteBrand, body: unknown, foreign = false) {
  const origin = `https://${SITE_PUBLIC_HOSTS[brand]}`;
  const response = await handleSiteRequest(
    new Request(`${origin}/api/${brand}-site/recommendations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: foreign ? "https://foreign.invalid" : origin,
      },
      body: JSON.stringify(body),
    }),
    brand,
  );
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return response;
}

test("POST recusa origem errada, texto livre, IDs inválidos, dados alheios e restauração automática", async () => {
  const body = { mode: "auto", intent: intent(budget) };
  assert.equal((await post("cordial", body, true)).status, 403);
  for (const invalid of [
    { ...body, brand: "morar" },
    { ...body, currentId: "x" },
    { ...body, savedIds: [] },
    { ...body, intent: intent({ q: "texto" }) },
    { ...body, intent: intent({ referencia: "100" }) },
    {
      ...body,
      intent: { ...body.intent, signals: [{ kind: "view", id: randomUUID(), phone: "x" }] },
    },
    { ...body, intent: intent({ ...budget, precoMax: 10 }) },
    {
      ...body,
      intent: intent(
        {},
        Array.from({ length: 13 }, () => property()),
      ),
    },
  ]) {
    assert.equal((await post("cordial", invalid)).status, 400);
  }
});

// Local PostgreSQL/WASM: use both real public channels and atomic rate RPCs. Only the
// PostgREST transport and paid gateway are simulated. No credentials, CRM or remote DB.
test("POST por marca: publicação, concorrência de IA, falhas, revalidação de preço e retirada", async (t) => {
  const db = await morarDatabase();
  const folder = new URL("../../drizzle/migrations/", import.meta.url);
  const migration = await readFile(new URL("0163_site_recommendations.sql", folder), "utf8");
  await db.exec(
    migration.slice(migration.indexOf("CREATE FUNCTION public.site_recommendation_candidates")),
  );
  const previousEnv = { ...process.env };
  const originalFetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = originalFetch;
    process.env = previousEnv;
    await db.close();
  });
  Object.assign(process.env, {
    SUPABASE_URL: "https://db.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test-key",
    PUBLIC_BOT_AI_KEY: "test-key",
    CORDIAL_SITE_RECOMMENDATIONS_AI: "true",
    MORAR_SITE_RECOMMENDATIONS_AI: "true",
    CORDIAL_SITE_RECOMMENDATIONS_PERCENT: "100",
    MORAR_SITE_RECOMMENDATIONS_PERCENT: "100",
    CORDIAL_SITE_RECOMMENDATIONS_AUTO: "true",
    MORAR_SITE_RECOMMENDATIONS_AUTO: "false",
  });
  let modelCalls = 0;
  let duringRanking: (() => Promise<void>) | undefined;
  let model: "reverse" | "invalid" | "unavailable" | "timeout" = "reverse";
  const version = randomUUID();
  const body = {
    mode: "auto",
    personalized: true,
    pilotSlot: 0,
    intent: { ...intent(budget), version },
  };
  const gatewayPayloads: string[] = [];
  const seenPaths: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const payload = JSON.parse(String(init?.body ?? "{}"));
    if (url.hostname === "ai.gateway.lovable.dev") {
      modelCalls++;
      await duringRanking?.();
      gatewayPayloads.push(payload.messages[1].content);
      if (model === "unavailable") return new Response("", { status: 503 });
      if (model === "timeout") throw new DOMException("Deadline", "TimeoutError");
      const { candidates } = JSON.parse(payload.messages[1].content);
      const order = candidates
        .map(({ id }: { id: number }) => ({ id, reason: "budget" }))
        .reverse();
      if (model === "invalid") order[0].id = 99;
      return Response.json({
        choices: [
          {
            message: {
              tool_calls: [
                { function: { name: "order_properties", arguments: JSON.stringify({ order }) } },
              ],
            },
          },
        ],
      });
    }
    if (url.pathname.endsWith("/site_recommendation_candidates")) {
      seenPaths.push(payload._brand + "_site_candidates");
      const rows = (
        await db.query<{ id: string; score: string }>(
          "select * from site_recommendation_candidates($1,$2,$3,$4,$5)",
          [
            payload._brand,
            JSON.stringify(payload.f),
            JSON.stringify(payload.pref),
            payload.excluded,
            payload.viewed,
          ],
        )
      ).rows;
      return Response.json(rows.map((r) => ({ ...r, score: Number(r.score) })));
    }
    if (url.pathname.endsWith("_site_settings"))
      return Response.json({ content: { whatsapp: "5555999999999" } });
    seenPaths.push(url.pathname);
    const name = url.pathname.split("/").at(-1)!;
    assert.match(name, /^(cordial|morar)_site_(take_rate|search|documents)$/);
    if (name.endsWith("_documents")) {
      const ids = url.searchParams.get("public_id")!.slice(4, -1).split(",");
      return Response.json(
        (
          await db.query(`SELECT public_id,document FROM ${name} WHERE public_id=ANY($1::uuid[])`, [
            ids,
          ])
        ).rows,
      );
    }
    const params = name.endsWith("_search")
      ? [JSON.stringify(payload.f)]
      : [payload._bucket, payload._limit, payload._seconds];
    const args = params.length === 1 ? "$1" : "$1,$2,$3";
    return Response.json(
      (await db.query<{ value: unknown }>(`SELECT ${name}(${args}) value`, params)).rows[0].value,
    );
  };
  async function run(brand: SiteBrand, request: unknown = body): Promise<RecommendationResult> {
    const response = await post(brand, request);
    assert.equal(response.status, 200);
    return response.json();
  }
  assert.deepEqual(await run("morar"), { items: [], autoEnabled: false });
  assert.equal(seenPaths.length, 0);
  process.env.MORAR_SITE_RECOMMENDATIONS_AUTO = "true";
  for (const brand of ["cordial", "morar"] as const) {
    const ns = `${brand}_site`;
    const start = modelCalls;
    seenPaths.length = 0;
    model = "reverse";
    const listed: string[] = [];
    for (const [n, price] of [240000, 250000, 260000, 1000000].entries()) {
      const id = randomUUID();
      await db.query(
        "INSERT INTO properties(id,carteira,source,codigo_cordial,codigo_morar,tipo,operacao,cidade,bairro,valor,dormitorios) VALUES($1,$2,'imobibrasil',$3,$4,'Casa','venda','Santa Rosa','Centro',$5,2)",
        [id, brand, `C${n}`, `M${n}`, price],
      );
      await db.query(
        "INSERT INTO property_images(property_id,storage_path,position,is_cover) VALUES($1,'p/cover.jpg',0,true)",
        [id],
      );
      const row = await db.query<{ id: string }>(
        `SELECT ${ns}_review($1,true,true,true,true,true,true) id`,
        [id],
      );
      listed.push(row.rows[0].id);
    }
    for (const pilotSlot of [10, 99]) {
      const control = await run(brand, { ...body, pilotSlot });
      assert.equal(control.exposure, 10);
      assert.equal(control.health, "deterministic");
    }
    assert.equal((await run(brand, { ...body, mode: "manual" })).health, "deterministic");
    assert.equal((await run(brand, { ...body, pilotSlot: undefined })).items.length, 0);
    assert.equal((await post(brand, { ...body, pilotSlot: -1 })).status, 400);
    assert.equal((await post(brand, { ...body, pilotSlot: 100 })).status, 400);
    assert.equal(modelCalls, start);
    const results = await Promise.all([run(brand), run(brand, { ...body, pilotSlot: 9 })]);
    assert.equal(modelCalls, start + 1);
    assert.ok(seenPaths.every((path) => path.includes(ns)));
    assert.ok(
      results.every(
        (r) =>
          r.items.length === 3 &&
          r.items.every(
            (p) => p.reference.startsWith(brand === "morar" ? "M" : "C") && p.price! <= 300000,
          ),
      ),
    );
    const ids = (result: RecommendationResult) => result.items.map((p) => p.id);
    assert.deepEqual(ids(results[0]), ids(results[1]).reverse());
    const baseline = ids(await run(brand));
    assert.equal(modelCalls, start + 1);
    for (model of ["invalid", "unavailable", "timeout"] as const) {
      const fallback = await run(brand, { ...body, intent: intent(budget) });
      assert.deepEqual(ids(fallback), baseline);
    }
    assert.equal(modelCalls, start + 4);
    const savedKey = process.env.PUBLIC_BOT_AI_KEY;
    delete process.env.PUBLIC_BOT_AI_KEY;
    delete process.env.LOVABLE_API_KEY;
    const noKey = await run(brand, { ...body, intent: intent(budget) });
    assert.deepEqual(ids(noKey), baseline);
    assert.equal(noKey.health, "fallback");
    process.env.PUBLIC_BOT_AI_KEY = savedKey;
    const [first, second, third] = listed;
    // An eligible listing can be withdrawn during the model call.
    model = "reverse";
    duringRanking = async () => {
      await db.query(`UPDATE ${ns}_publications SET state='withdrawn' WHERE public_id=$1`, [
        second,
      ]);
    };
    const afterWithdrawal = await run(brand, { ...body, intent: intent(budget) });
    duringRanking = undefined;
    assert.deepEqual(
      ids(afterWithdrawal),
      [...baseline].reverse().filter((id) => id !== second),
    );
    const changed = (
      await db.query<{ id: string }>(
        `UPDATE properties SET valor=275000 WHERE id=(SELECT property_id FROM ${ns}_publications WHERE public_id=$1) RETURNING id`,
        [third],
      )
    ).rows[0];
    await db.query(`SELECT ${ns}_review($1,true,true,true,true,true,true)`, [changed.id]);
    const saved = {
      mode: "manual",
      intent: { ...intent(), version },
      savedIds: [third, first, second],
      profile: results[0].profile,
    };
    const reopened = await run(brand, saved);
    assert.deepEqual(ids(reopened), [third, first]);
    assert.equal(reopened.items[0].price, 275000);
    assert.deepEqual(ids(await run(brand, { ...saved, currentId: third })), [first]);
    assert.deepEqual(ids(await run(brand, { ...saved, savedIds: [second] })), []);
    assert.deepEqual(ids(await run(brand, { ...body, currentId: third, intent: intent(budget) })), [
      first,
    ]);
    assert.equal(modelCalls, start + 5);
    await db.query(
      `UPDATE ${ns}_rate_limits SET hits=120 WHERE expires_at BETWEEN now()+interval '23 hours' AND now()+interval '25 hours'`,
    );
    assert.deepEqual(
      ids(await run(brand, { ...body, intent: intent(budget) })).sort(),
      [first, third].sort(),
    );
    assert.equal(modelCalls, start + 5);
    assert.ok(!JSON.stringify(results[0].profile).includes("signals"));
    assert.ok(
      gatewayPayloads.every((p) => !p.includes(version) && !listed.some((id) => p.includes(id))),
    );
    // Two controlled intentions against the same published catalogue. The most
    // relevant groups predate twenty newer, less similar houses.
    const groups: string[][] = [[], []];
    for (let i = 0; i < 32; i++) {
      const group = i < 5 ? 0 : i < 10 ? 1 : 2;
      const id = randomUUID();
      await db.query(
        "INSERT INTO properties(id,carteira,source,codigo_cordial,codigo_morar,tipo,operacao,cidade,bairro,valor,dormitorios,vagas,area_construida) VALUES($1,$2,'imobibrasil',$3,$4,$5,'venda','Santa Rosa',$6,$7,2,$8,90)",
        [
          id,
          brand,
          `CQ${i}`,
          `MQ${i}`,
          i === 30 ? "Terreno" : "Casa",
          ["Cruzeiro", "Planalto", "Outro"][group],
          i === 31 ? 300001 : 250000,
          [1, 2, 0][group],
        ],
      );
      await db.query(
        "INSERT INTO property_images(property_id,storage_path,position,is_cover) VALUES($1,'p/cover.jpg',0,true)",
        [id],
      );
      const row = await db.query<{ id: string }>(
        `SELECT ${ns}_review($1,true,true,true,true,true,true) id`,
        [id],
      );
      if (group < 2) groups[group].push(row.rows[0].id);
    }
    const firstPage = await db.query<{ items: PublicProperty[] }>(
      `SELECT ${ns}_search($1)->'items' items`,
      [JSON.stringify(budget)],
    );
    assert.equal(firstPage.rows[0].items.length, 12);
    const winners: string[][] = [];
    for (const [i, group] of groups.entries()) {
      const signals = [
        { id: group[0], kind: "favorite" },
        { id: group[1], kind: "detail" },
        { id: listed[3], kind: "detail" },
      ];
      const request = { ...body, intent: { ...intent(budget), signals } };
      const ranked = await run(brand, request);
      assert.deepEqual(ids(ranked), ids(await run(brand, request)));
      assert.equal(ranked.items.length, 3);
      assert.equal(ranked.profile?.filters.precoMax, 300000);
      assert.equal(ranked.profile?.filters.bairro, undefined);
      assert.equal(new Set(Object.values(ranked.reasons!)).size, 3);
      assert.ok(
        ranked.items.every(
          (p) =>
            group.slice(2).includes(p.id) &&
            p.district === ["Cruzeiro", "Planalto"][i] &&
            p.parking === i + 1 &&
            matchesCriteria(p, budget) &&
            !firstPage.rows[0].items.some((old) => old.id === p.id),
        ),
      );
      winners.push(ids(ranked));
    }
    assert.ok(!winners[0].some((id) => winners[1].includes(id)));
    assert.deepEqual(
      (await run(brand, { ...body, intent: intent({ tipo: "Casa", finalidade: "venda" }) })).health,
      "insufficient",
    );
    assert.equal(
      (await run(brand, { ...body, intent: intent({ ...budget, bairro: "Sem estoque" }) })).health,
      "inventory",
    );
    // The removed opt-in flag may still arrive from open pages; it is ignored.
    assert.deepEqual(
      ids(await run(brand, { ...body, personalized: false })),
      ids(await run(brand, body)),
    );
    assert.deepEqual(
      ids(await run(brand, { ...body, mode: "manual", personalized: false, intent: intent({}) })),
      [],
    );
  }
});

test("Hectares são exibição. Compara só o mesmo campo já normalizado em m²", () => {
  const a = property({
    type: "Terreno",
    areas: { terreno: 10000, construida: 80, total: 80000, util: null },
    areaUnits: { terreno: "ha" },
  });
  const b = property({ ...a, id: randomUUID(), areaUnits: { terreno: "m2" } });
  const resolved = resolveIntent(intent({}, [a, b]), [a, b], 1.3)!;
  assert.equal(resolved.preferences.area?.value, 10000);
  assert.equal(resolved.preferences.area?.kind, "terreno");
  assert.ok(matchesCriteria(a, { areaTipo: "terreno", areaMin: 9999, areaMax: 10001 }));
  assert.ok(!matchesCriteria(a, { areaTipo: "util", areaMin: 1 }));
  const other = property({
    ...b,
    id: randomUUID(),
    areas: { ...b.areas, terreno: null, total: 10000 },
  });
  const ranked = rankCandidates(
    [b, other],
    resolved,
    new Map([
      [b.id, 20],
      [other.id, 19],
    ]),
  );
  assert.deepEqual(
    ranked.map((p) => p.areaDistance),
    [0, null],
  );
  assert.equal(
    rankCandidates(
      [b, other],
      resolved,
      new Map([
        [b.id, 50],
        [other.id, 10],
      ]),
    ).length,
    1,
  );
});

test("Uma impressão não decide o perfil e uma preferência não vira filtro", () => {
  const a = property({ district: "Centro", parking: 2 }),
    b = property({ district: "Outro", parking: 1 });
  const resolved = resolveIntent(
    {
      ...intent(budget),
      signals: [
        { id: a.id, kind: "favorite" },
        { id: b.id, kind: "view" },
      ],
    },
    [a, b],
    1.3,
  )!;
  assert.equal(resolved.preferences.parking?.value, 2);
  assert.equal(resolved.preferences.district?.value, "Centro");
  assert.deepEqual(eligible([b], resolved.profile), [b]);
  const unknown = property({ priceMode: "consulte", price: null });
  assert.equal(resolveIntent(intent({}, [a, unknown]), [a, unknown], 1.3), undefined);
});
