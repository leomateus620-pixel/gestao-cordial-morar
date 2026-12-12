import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptLeadResponse } from "../../src/lib/cordial-site/lead-receipt";
import { receivedLead } from "../../src/lib/cordial-site/lead-receipt.server";

test(
  "o recibo do canal confirma antes de uma prova lenta, sem perder o evento",
  { timeout: 2000 },
  async () => {
    let finish!: (value: string) => void;
    const proof = new Promise<string>((resolve) => {
      finish = resolve;
    });
    const res = receivedLead({ "Cache-Control": "no-store" }, () => proof);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    const copy = res.clone();
    const events: string[] = [];
    await acceptLeadResponse(res, (p) => events.push(p));
    assert.deepEqual(events, []);
    finish("proof");
    assert.equal((await copy.json()).audienceProof, "proof");
    assert.deepEqual(events, ["proof"]);
  },
);

test("falha de medição mantém o recibo, falha comercial não confirma", async () => {
  const broken = receivedLead({}, async () => {
    throw new Error("measurement unavailable");
  });
  const body = await broken.json();
  assert.equal(body.ok, true);
  assert.equal(body.audienceProof, undefined);
  await acceptLeadResponse(receivedLead({}));
  await assert.rejects(acceptLeadResponse(Response.json({ ok: false }, { status: 201 })));
  await assert.rejects(
    acceptLeadResponse(
      Response.json({ ok: true }, { status: 503, headers: { "X-Site-Lead-Received": "1" } }),
    ),
  );
});
