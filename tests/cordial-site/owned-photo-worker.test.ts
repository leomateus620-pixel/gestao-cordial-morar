import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { checksum } from "../../src/lib/cordial-site/media-derivatives.server";
import { runOwnedPhotoWorker } from "../../src/lib/imoveis/owned-photo-worker.server";
import { publicationPhotoResponse } from "../../src/lib/imoveis/owned-photo-storage.server";
import { encodeJpeg } from "../../src/lib/imoveis/watermark-purejs.server";

const id = "00000000-0000-4000-8000-000000000001";
const cordial = "00000000-0000-4000-8000-000000000002";
const morar = "00000000-0000-4000-8000-000000000003";
const plan = {
  exposure: 0.21,
  shadows: 0.035,
  contrast: 1.01,
  saturation: 1,
  warmth: 0,
  sharpness: 0.1,
  reason: "Abrir sombras.",
  focalX: 0.4,
  focalY: 0.65,
};
const event = (data: object) => `data: ${JSON.stringify(data)}\r\n\r\n`;

test("a rate rejection, an accepted timeout and a partial storage failure resume one analysis and two brand outputs", async () => {
  const raw = encodeJpeg(
    { width: 360, height: 220, data: new Uint8Array(360 * 220 * 4).fill(80) },
    90,
  );
  const original = raw.slice();
  const source = {
    id,
    source_path: "fixture/original.jpg",
    source_checksum: await checksum(raw),
    treatment_version: "faithful-tone-v2",
    provider_id: null as string | null,
    attempts: 0,
    plan: null as typeof plan | null,
  };
  const work: unknown[] = [];
  const files = new Map<string, Uint8Array>();
  const supplier: string[] = [];
  const outcomes: Array<Record<string, unknown>> = [];
  let failCard = true;
  let lastManifest: Record<string, unknown> | undefined;
  const db = createClient("https://photo-qa.invalid", "local-service-fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const resource = url.pathname.split("/").at(-1);
        if (resource?.startsWith("owned_photo_") && url.pathname.includes("/rest/v1/")) {
          const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
          if (resource === "owned_photo_claim") return Response.json(work.shift() ?? null);
          if (resource === "owned_photo_begin_analysis") return Response.json(true);
          if (resource === "owned_photo_analysis") {
            source.provider_id = body.provider_id;
            return Response.json([{ id }]);
          }
          if (
            resource === "owned_photo_finish_analysis" ||
            resource === "owned_photo_finish_asset"
          ) {
            outcomes.push(body);
            if (body._plan) source.plan = body._plan;
            if (body._variants) lastManifest = body._variants;
            return Response.json(true);
          }
          if (resource === "owned_photo_assets") return Response.json([{ variants: lastManifest }]);
        }
        if (url.pathname.includes("/property-images/")) return new Response(new Uint8Array(raw));
        const key = url.pathname.split("/owned-publication-photos/")[1];
        if (key && init?.method === "POST") {
          if (key.includes("/morar/") && key.endsWith("/card.jpg") && failCard) {
            failCard = false;
            return Response.json(
              { message: "fixture storage unavailable", statusCode: "503" },
              { status: 503 },
            );
          }
          if (files.has(key))
            return Response.json({ message: "duplicate", statusCode: "409" }, { status: 409 });
          files.set(key, new Uint8Array(await new Response(init.body).arrayBuffer()));
          return Response.json({ Key: key });
        }
        const stored = files.get(key);
        return stored
          ? new Response(new Uint8Array(stored))
          : Response.json({ message: "Object not found", statusCode: "404" }, { status: 404 });
      },
    },
  });
  const origFetch = globalThis.fetch;
  const origKey = process.env.LOVABLE_API_KEY;
  process.env.LOVABLE_API_KEY = "only-for-qa";
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "ai.gateway.lovable.dev");
    supplier.push(init?.method ?? "GET");
    if (supplier.length === 1)
      return new Response(null, { status: 429, headers: { "Retry-After": "87" } });
    if (supplier.length === 2) {
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.store, true);
      assert.match(payload.input[0].content[1].image_url, /^data:image\/jpeg;base64,/);
      const created = event({ type: "response.created", response: { id: "resp_photo_qa" } });
      return new Response(
        new ReadableStream({
          start(c) {
            const encoder = new TextEncoder();
            c.enqueue(encoder.encode(created.slice(0, -3)));
            c.enqueue(encoder.encode(created.slice(-3)));
            c.close();
          },
        }),
      );
    }
    assert.equal(supplier.at(-1), "GET");
    assert.equal(url.pathname, "/v1/responses/resp_photo_qa");
    return Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text: JSON.stringify(plan) }] }],
    });
  };

  try {
    async function analysis() {
      work.push({ kind: "analysis", analysis: { ...source, attempts: ++source.attempts } });
      return runOwnedPhotoWorker(db);
    }
    assert.equal((await analysis()).state, "retry");
    assert.equal(outcomes.at(-1)?._delay, 87);
    assert.equal(outcomes.at(-1)?._supplier_rejected, true);
    assert.equal((await analysis()).state, "retry");
    assert.equal(source.provider_id, "resp_photo_qa");
    assert.equal((await analysis()).state, "ready");
    assert.deepEqual(source.plan, plan);
    const render = async (brand: "cordial" | "morar", assetId: string, attempts: number) => {
      work.push({ kind: "render", id: assetId, brand, analysis: source, attempts });
      return runOwnedPhotoWorker(db);
    };
    assert.equal((await render("cordial", cordial, 1)).state, "ready");
    assert.equal((await render("morar", morar, 1)).state, "retry");
    assert.equal((await render("morar", morar, 2)).state, "ready");
    assert.deepEqual(supplier, ["POST", "POST", "GET"]);
    assert.equal(files.size, 7, "one normalized source and six immutable branded files");
    assert.notDeepEqual(
      files.get(`owned-photos/cordial/${cordial}/full.jpg`),
      files.get(`owned-photos/morar/${morar}/full.jpg`),
    );
    assert.deepEqual(raw, original);
    const response = (authorize: boolean, req?: Request) =>
      publicationPhotoResponse(
        db,
        `owned-photos/morar/${morar}`,
        morar,
        "morar",
        "card",
        async () => authorize,
        req,
      );
    const served = await response(true);
    assert.equal(served.status, 200);
    assert.deepEqual(
      new Uint8Array(await served.arrayBuffer()),
      files.get(`owned-photos/morar/${morar}/card.jpg`),
    );
    const condition = new Request("https://fixture.invalid/", {
      headers: { "If-None-Match": served.headers.get("ETag")! },
    });
    assert.equal((await response(true, condition)).status, 304);
    assert.equal((await response(false, condition)).status, 404);
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.LOVABLE_API_KEY;
    else process.env.LOVABLE_API_KEY = origKey;
  }
});
