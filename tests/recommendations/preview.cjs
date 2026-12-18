// Run from an isolated Node build (see docs/recommendations-validation.md).
// Loopback only. Never inherit production credentials, analytics, AI or a remote database.
const { createServer, request } = require("node:http");
const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { gzipSync } = require("node:zlib");
const host = "127.0.0.1";
const brands = ["cordial", "morar"];
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const phones = { cordial: "5500000000001", morar: "5500000000002" };
const image = Object.fromEntries(
  brands.map((b) => [
    b,
    readFileSync(
      process.env["QA_IMAGE_" + b.toUpperCase()] || "public/" + b + "-site/og-default.jpg",
    ),
  ]),
);
const properties = Object.fromEntries(
  brands.map((brand, b) => [
    brand,
    [200000, 250000, 300000, 1000000, 260000, 230000, 1500, null, 210000, 1750].map((price, i) => ({
      id: uuid(100 + b * 100 + i),
      reference: String(1001 + b * 1000 + i),
      operation: [6, 9].includes(i) ? "aluguel" : "venda",
      type: i === 4 ? "Terreno" : [5, 6, 9].includes(i) ? "Apartamento" : "Casa",
      district: i === 8 ? "Jardim" : "Centro",
      city: "Santa Rosa",
      state: "RS",
      address: null,
      price,
      priceMode: price ? "fixo" : "consulte",
      bedrooms: 2,
      bathrooms: 1,
      suites: null,
      parking: 1,
      areas: { util: 88, total: 120, construida: 95, terreno: null },
      furnished: null,
      exchange: null,
      financing: null,
      stage: null,
      featured: false,
      publishedAt: "2026-11-24T12:00:00Z",
      description: "Ficha de teste local.",
      features: [],
      cover: {
        id: uuid(500 + b * 100 + i),
        version: "a".repeat(32),
        width: 800,
        height: 600,
        position: 0,
      },
      photoCount: 1,
    })),
  ]),
);
const changes = new Map();
const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || "{}");
};
const database = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:5209/");
  const send = (data) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(data));
  };
  if (url.pathname === "/fixture" && req.method === "POST") {
    const { brand, sold, id, price } = await readBody(req);
    if (!brands.includes(brand)) {
      res.writeHead(400).end();
      return;
    }
    if (!id) changes.delete(brand);
    else changes.set(brand, { sold, id, price });
    return send(true);
  }
  const rpc = url.pathname.split("/").at(-1);
  const body = await readBody(req);
  if (rpc === "site_audience_collection_status" || rpc.endsWith("_take_rate")) return send(true);
  if (rpc === "site_audience_ingest") return send("ok");
  const brand = brands.find((b) => rpc.startsWith(b + "_site_")) || body._brand;
  if (!brands.includes(brand)) return send([]);
  const patch = changes.get(brand);
  const rows = properties[brand].flatMap((row) =>
    row.id !== patch?.id ? [row] : patch.sold ? [] : [{ ...row, price: patch.price }],
  );
  const ids = url.searchParams.get("public_id");
  const selected = rows.filter((p) => !ids || ids.includes(p.id));
  if (rpc === "owned_photo_read_gallery")
    return send(rows.filter((p) => p.id === body._public_id).map((p) => p.cover));
  const f = body.f || {};
  const filtered = rows.filter(
    (p) =>
      (!f.tipo || f.tipo === p.type) &&
      (!f.finalidade || f.finalidade === p.operation) &&
      (!f.bairro || f.bairro === p.district) &&
      (!f.valorModo || p.priceMode === f.valorModo) &&
      (!f.precoMin || p.price >= f.precoMin) &&
      (!f.precoMax || (p.price && p.price <= f.precoMax)),
  );
  if (rpc === "site_recommendation_candidates")
    return send(
      filtered
        .filter((p) => !body.excluded.includes(p.id))
        .map((p, i) => ({ id: p.id, score: 20 - i })),
    );
  switch (rpc.slice(brand.length + 6)) {
    case "settings":
      return send({ content: { whatsapp: phones[brand], privacy: "Teste local." } });
    case "facets":
    case "filtered_facets":
      return send({
        total: rows.length,
        types: ["Casa", "Terreno", "Apartamento"].map((value) => ({
          value,
          count: rows.filter((p) => p.type === value).length,
        })),
        cities: [{ value: "Santa Rosa", count: rows.length }],
        districts: [
          { value: "Centro", city: "Santa Rosa", count: rows.length - 1 },
          { value: "Jardim", city: "Santa Rosa", count: 1 },
        ],
        stages: [],
      });
    case "search":
      return send({ total: filtered.length, items: f.pagina > 1 ? [] : filtered });
    case "count":
      return send(filtered.length);
    case "eligible":
    case "documents": {
      const docs = selected.map((document) => ({
        public_id: document.id,
        property_id: document.id,
        document,
      }));
      return send(req.headers.accept?.includes("vnd.pgrst.object") ? docs[0] || null : docs);
    }
    case "showcase_active":
      return send(null);
    default:
      return send([]);
  }
});
// One shared downstream queue per cold page. Apply the same shaping to both engines.
const queues = new Map();
async function transmit(req, res, code, headers, data) {
  const page = req.headers["x-qa-run"];
  if (typeof page === "string" && /^(3G|4G)-[a-z0-9-]{1,64}$/.test(page)) {
    const is3G = page.startsWith("3G-");
    const now = Date.now();
    const end =
      Math.max(queues.get(page) || 0, now + (is3G ? 300 : 85)) +
      Math.ceil(data.length / (is3G ? 200 : 1125));
    queues.set(page, end);
    await new Promise((resolve) => setTimeout(resolve, end - now));
  }
  res.writeHead(code, headers).end(data);
}
const proxy = createServer((req, res) => {
  const brand = brands.find((b) => req.headers.host === b + ".localhost:5208");
  if (
    !brand ||
    !(
      req.method === "GET" ||
      (req.method === "POST" &&
        /^\/api\/(cordial|morar)-site\/(audience|recommendations)$/.test(req.url))
    )
  )
    return res.writeHead(403).end();
  if (req.url.startsWith("/api/" + brand + "-site/media/"))
    return transmit(
      req,
      res,
      200,
      { "content-type": "image/jpeg", "content-length": image[brand].length },
      image[brand],
    );
  const upstream = request(
    {
      host,
      port: req.headers["x-qa-feature"] === "off" ? 5206 : 5207,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, "accept-encoding": "identity", "cf-connecting-ip": "192.0.2.10" },
    },
    async (r) => {
      const chunks = [];
      for await (const chunk of r) chunks.push(chunk);
      let data = Buffer.concat(chunks);
      const headers = { ...r.headers };
      delete headers["transfer-encoding"];
      if (
        !headers["content-encoding"] &&
        /(text|javascript|json)/.test(headers["content-type"]) &&
        req.headers["accept-encoding"]?.includes("gzip")
      ) {
        data = gzipSync(data);
        headers["content-encoding"] = "gzip";
      }
      headers["content-length"] = data.length;
      await transmit(req, res, r.statusCode, headers, data);
    },
  );
  upstream.on("error", () => res.writeHead(502).end());
  req.pipe(upstream);
});
const env = {
  HOST: host,
  PORT: "5207",
  SUPABASE_URL: "http://127.0.0.1:5209",
  SUPABASE_SERVICE_ROLE_KEY: "qa-only-local",
  SUPABASE_PUBLISHABLE_KEY: "qa-only-local",
  SITE_AUDIENCE_ENV: "qa",
  SITE_AUDIENCE_LOCAL_QA: "true",
  SITE_AUDIENCE_INGRESS_VERIFIED: "true",
  SITE_AUDIENCE_RATE_SECRET: "qa-only-audience-abuse-key-local-only",
};
for (const brand of brands) {
  const key = brand.toUpperCase() + "_SITE";
  env["VITE_" + key + "_PUBLIC_HOST"] = env[key + "_AUDIENCE_QA_HOST"] = brand + ".localhost:5208";
  env[key + "_AUDIENCE_POLICY_VERSION"] = "qa-v1";
  env[key + "_ENV"] = "preview";
  env[key + "_RATE_SECRET"] = "qa-local-catalog-only";
  env[key + "_RECOMMENDATIONS_PERCENT"] = "100";
  env[key + "_RECOMMENDATIONS_AUTO"] = process.env.QA_DISABLE === brand ? "false" : "true";
}
// Start the worker only once both loopback ports are bound.
database.listen(5209, host, () =>
  proxy.listen(5208, host, () => {
    const app = spawn(process.execPath, [".output/server/index.mjs"], { env, stdio: "inherit" });
    const control = spawn(process.execPath, [".output/server/index.mjs"], {
      env: {
        ...env,
        PORT: "5206",
        CORDIAL_SITE_RECOMMENDATIONS_DISABLED: "true",
        MORAR_SITE_RECOMMENDATIONS_DISABLED: "true",
      },
      stdio: "inherit",
    });
    for (const signal of ["SIGINT", "SIGTERM"])
      process.once(signal, () => {
        control.kill(signal);
        app.kill(signal);
      });
    app.once("exit", () => control.kill());
    app.once("exit", (status) => process.exit(status ?? 1));
  }),
);
