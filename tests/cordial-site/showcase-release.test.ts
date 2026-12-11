import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { encodeJpeg } from "../../src/lib/imoveis/watermark-purejs.server";
import {
  bannerDimensions,
  generate,
  showcasePhotoLocation,
} from "../../src/lib/cordial-site/showcase.server";

const width = 960,
  height = 640;
const photo = encodeJpeg({ width, height, data: new Uint8Array(width * height * 4).fill(128) }, 84);
const asset = "00000000-0000-4000-8000-000000000001";

test("lê o tamanho do banner e resolve a galeria tratada só na marca autorizada", () => {
  assert.deepEqual(bannerDimensions(photo), { width, height });
  assert.equal(bannerDimensions(photo.subarray(0, 17)), null);
  assert.deepEqual(showcasePhotoLocation("cordial", `owned-photos/cordial/${asset}`, "full"), {
    bucket: "owned-publication-photos",
    path: `owned-photos/cordial/${asset}/full.jpg`,
  });
  assert.equal(showcasePhotoLocation("morar", `owned-photos/cordial/${asset}`, "full"), null);
});

test("as duas marcas liberam banner salvo sem revisor, mantendo o original se a galeria for retirada", async (t) => {
  const previous = process.env.LOVABLE_API_KEY;
  process.env.LOVABLE_API_KEY = "chave-de-teste";
  t.after(() => {
    if (previous === undefined) delete process.env.LOVABLE_API_KEY;
    else process.env.LOVABLE_API_KEY = previous;
  });
  const db = createClient("https://showcase-qa.invalid", "chave-teste", {
    auth: { persistSession: false },
  });
  for (const { brand, revoked } of [
    { brand: "morar", revoked: false },
    { brand: "cordial", revoked: false },
    { brand: "cordial", revoked: true },
  ] as const) {
    let reads = 0;
    let saves = 0;
    let publishedPatch: Record<string, unknown> = {};
    const mocked = t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      if (url.hostname === "ai.gateway.lovable.dev") {
        assert.equal((init?.body as FormData).get("model"), "openai/gpt-image-2.5-sunburst");
        return new Response(
          `data: ${JSON.stringify({ type: "image_edit.completed", b64_json: Buffer.from(photo).toString("base64") })}\n\n`,
        );
      }
      if (url.pathname.includes("owned-publication-photos"))
        return new Response(new Uint8Array(photo));
      if (url.pathname.includes(`/storage/v1/object/${brand}-showcase/`)) {
        saves++;
        return Response.json({ Key: "teste.jpg" });
      }
      if (url.pathname.endsWith("_authorized_media")) {
        assert.equal(url.searchParams.get("public_id"), "eq.public");
        reads++;
        return Response.json(
          revoked && reads > 1 ? [] : [{ storage_path: `owned-photos/${brand}/${asset}` }],
        );
      }
      if (url.pathname.endsWith("_weeks")) {
        if (init?.method === "PATCH") {
          const values = JSON.parse(String(init.body));
          if (values.lease === null) publishedPatch = values;
          return Response.json([{ id: "week" }]);
        }
        return Response.json([
          {
            id: "week",
            state: "agendado",
            week_start: "2026-11-09",
            attempts: 0,
            media_id: "media",
            media_version: "v1",
            public_id: "public",
          },
        ]);
      }
      if (url.pathname.endsWith("_attempts")) return new Response(null, { status: 204 });
      throw new Error(`unexpected request ${url.pathname}`);
    });
    try {
      const outcome = await generate(db, "week", undefined, brand);
      assert.equal(outcome.ok, !revoked);
      assert.equal(saves, 1);
      if (revoked) {
        assert.equal(publishedPatch.state, "falhou");
        assert.equal(publishedPatch.approved_at, undefined);
      } else {
        assert.equal(publishedPatch.state, "pronto");
        assert.equal(publishedPatch.use_original, false);
        assert.equal(publishedPatch.approved_by, null);
        assert.ok(publishedPatch.approved_at);
      }
    } finally {
      mocked.mock.restore();
    }
  }
});
