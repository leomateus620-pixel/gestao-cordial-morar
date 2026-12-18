// HTTP test against preview.cjs. No direct calls to internal code or model mocks.
const assert = require("node:assert/strict");
const { request } = require("node:http");
const { randomUUID } = require("node:crypto");
const sale = { finalidade: "venda", tipo: "Casa", precoMin: 200000, precoMax: 300000 };
const rent = { finalidade: "aluguel", tipo: "Apartamento", precoMax: 2000 };
const origin = (brand) => "http://" + brand + ".localhost:5208";
const endpoint = (brand) => "/api/" + brand + "-site/recommendations";
const uuid = (brand, index) =>
  "00000000-0000-4000-8000-" + String((brand === "cordial" ? 100 : 200) + index).padStart(12, "0");

function post(brand, body, path = endpoint(brand), source = origin(brand)) {
  const host = new URL(origin(brand)).host;
  const json = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: 5208,
        method: "POST",
        path,
        headers: {
          host,
          origin: source,
          "content-type": "application/json",
          "content-length": Buffer.byteLength(json),
        },
      },
      async (res) => {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        const content = Buffer.concat(chunks).toString();
        resolve({
          status: res.statusCode,
          data: res.statusCode === 200 ? JSON.parse(content) : null,
        });
      },
    );
    req.on("error", reject);
    req.end(json);
  });
}
const patch = (brand, change = {}) =>
  fetch("http://127.0.0.1:5209/fixture", {
    method: "POST",
    body: JSON.stringify({ brand, ...change }),
  }).then((res) => assert.equal(res.status, 200));
async function check(brand) {
  await patch(brand);
  const id = (i) => uuid(brand, i);
  const other = brand === "cordial" ? "morar" : "cordial";
  const body = (filters, signals = []) => ({
    mode: "auto",
    pilotSlot: 0,
    personalized: true,
    intent: {
      version: randomUUID(),
      filters,
      signals: signals.map((i) => ({ kind: "detail", id: id(i) })),
    },
  });
  const read = async (request) => {
    const result = await post(brand, request);
    assert.equal(result.status, 200);
    assert.equal(result.data.autoEnabled, true);
    return result.data;
  };
  const result = await read(body(sale, [3]));
  assert.deepEqual(
    result.items.map((p) => p.id),
    [id(0), id(1), id(2)],
  );
  for (const p of result.items) {
    assert.equal(p.type, "Casa");
    assert.equal(p.operation, "venda");
    assert.equal(p.priceMode, "fixo");
    assert.ok(p.price >= 200000 && p.price <= 300000);
  }
  const rented = await read(body(rent));
  assert.deepEqual(
    rented.items.map((p) => p.id),
    [id(6), id(9)],
  );
  assert.ok(rented.items.every((p) => p.operation === "aluguel" && p.type === "Apartamento"));
  assert.equal((await read(body({ ...sale, bairro: "Jardim" }))).items.length, 1);
  assert.equal((await read(body({ ...sale, precoMin: 1, precoMax: 1000 }))).items.length, 0);
  assert.ok(!(await read({ ...body(sale), currentId: id(0) })).items.some((p) => p.id === id(0)));
  for (const signals of [[0], [0, 0], [0, 3], [0, 5], [5, 6]])
    assert.deepEqual((await read(body({}, signals))).items, []);
  const inferred = await read(body({}, [0, 1]));
  assert.equal(inferred.profile?.inferredBudget, true);
  assert.ok(
    inferred.items.length > 0 &&
      inferred.items.every((p) => p.type === "Casa" && p.price >= 190000 && p.price <= 262500),
  );
  const repeat = {
    ...body({}),
    mode: "manual",
    profile: result.profile,
    savedIds: [id(2), id(1), id(0)],
  };
  try {
    await patch(brand, { id: id(1), sold: true });
    assert.deepEqual(
      (await read(repeat)).items.map((p) => p.id),
      [id(2), id(0)],
    );
    await patch(brand, { id: id(1), price: 275000 });
    assert.deepEqual(
      (await read(repeat)).items.map((p) => p.price),
      [300000, 275000, 200000],
    );
    await patch(brand, { id: id(1), price: 305000 });
    assert.deepEqual(
      (await read(repeat)).items.map((p) => p.id),
      [id(2), id(0)],
    );
  } finally {
    await patch(brand);
  }
  assert.deepEqual((await read({ ...repeat, savedIds: [uuid(other, 1)] })).items, []);
  assert.equal((await post(brand, body(sale), endpoint(other))).status, 404);
  assert.equal((await post(brand, body(sale), endpoint(brand), origin(other))).status, 403);
  for (const invalid of [
    body({ ...sale, q: "texto" }),
    body({ ...sale, referencia: "1001" }),
    { ...body(sale), contact: "test" },
    body({ ...sale, precoMax: -1 }),
    { ...body(sale), intent: { version: "inválido" } },
  ])
    assert.equal((await post(brand, invalid)).status, 400);
  console.log(brand, "catálogo HTTP e fallback sem chave OK");
}
async function checkSwitch(disabled) {
  assert.ok(["cordial", "morar"].includes(disabled));
  for (const brand of ["cordial", "morar"]) {
    const enabled = brand !== disabled;
    const intent = { version: randomUUID(), filters: sale, signals: [] };
    for (const mode of ["auto", "manual"]) {
      const result = await post(brand, { mode, intent, personalized: true, pilotSlot: 0 });
      assert.equal(result.status, 200);
      assert.equal(result.data.autoEnabled, enabled);
      assert.equal(result.data.items.length, !enabled && mode === "auto" ? 0 : 3);
    }
    console.log(brand, "apresentação automática", enabled, "abertura manual OK");
  }
}
if (require.main === module)
  (async () => {
    if (process.env.QA_DISABLE) return checkSwitch(process.env.QA_DISABLE);
    for (const b of ["cordial", "morar"]) await check(b);
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { origin, patch, uuid };
