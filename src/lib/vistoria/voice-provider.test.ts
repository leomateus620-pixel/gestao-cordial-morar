import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { organizeTranscript, SSE_MAX_BYTES, transcribeAudio, VoiceProviderError } from "./voice.server";

const phrase = "O rodapé da sala está íntegro.";
const audio = new Blob([new Uint8Array(100)], { type: "audio/wav" });
const final = JSON.stringify({ type: "transcript.text.done", text: phrase });
const delta = JSON.stringify({ type: "transcript.text.delta", delta: "O rodapé" });

function gateway(t: TestContext, body: string, type: string, fragmented = false) {
  const key = process.env.LOVABLE_API_KEY;
  const enabled = process.env.VISTORIA_VOZ_ATIVA;
  process.env.LOVABLE_API_KEY = "fixture";
  process.env.VISTORIA_VOZ_ATIVA = "true";
  t.after(() => {
    if (key === undefined) delete process.env.LOVABLE_API_KEY;
    else process.env.LOVABLE_API_KEY = key;
    if (enabled === undefined) delete process.env.VISTORIA_VOZ_ATIVA;
    else process.env.VISTORIA_VOZ_ATIVA = enabled;
  });
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    assert.equal((init.body as FormData).get("file") instanceof Blob, true);
    const bytes = new TextEncoder().encode(body);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (fragmented) for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        else controller.enqueue(bytes);
        controller.close();
      },
    });
    return new Response(stream, { headers: { "Content-Type": type } });
  });
  return () => transcribeAudio(audio, "relato.wav");
}

for (const end of ["\n", "\r\n", "\r"]) {
  test(
    "aceita SSE fragmentado, acentos e evento final no EOF com " + JSON.stringify(end),
    async (t) => {
      const events = [": keepalive", "", "data: " + delta, "", "data: " + final].join(end);
      assert.equal(await gateway(t, events, "text/event-stream; charset=utf-8", true)(), phrase);
    },
  );
}
test("resposta JSON completa contém o original a revisar", async (t) => {
  assert.equal(await gateway(t, JSON.stringify({ text: phrase }), "application/json")(), phrase);
});
test("reconhece eventos com cabeçalho genérico", async (t) => {
  assert.equal(await gateway(t, "data: " + final, "text/plain")(), phrase);
});
test("texto final explicitamente vazio representa ausência de fala", async (t) => {
  assert.equal(
    await gateway(
      t,
      'data: {"type":"transcript.text.done","text":""}\n\ndata: [DONE]\n\n',
      "text/event-stream",
    )(),
    "",
  );
});
for (const [name, body, type] of [
  ["deltas sem final", "data: " + delta + "\r\n\r\ndata: [DONE]", "text/event-stream"],
  ["erro no stream", "data: " + final + '\n\ndata: {"type":"error"}', "text/event-stream"],
  ["evento truncado", 'data: {"type":', "text/event-stream"],
  ["corpo vazio", "", "application/json"],
  ["JSON sem texto", "{}", "application/json"],
  ["resposta HTML", "<html></html>", "text/html"],
  ["resposta extensa", " ".repeat(SSE_MAX_BYTES + 1), "application/json"],
]) {
  test("preserva o áudio para nova tentativa em caso de " + name, async (t) => {
    await assert.rejects(
      gateway(t, body, type)(),
      (e: unknown) =>
        e instanceof VoiceProviderError &&
        e.status === 502 &&
        e.message.includes("áudio está salvo"),
    );
  });
}

const observation = { elemento: "Rodapé", estado: "íntegro", material: null, cor: null, avaria: null, local: null, teste: null };
const structured = JSON.stringify({ observacoes: [observation] });
const response = { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: structured }] }] };
for (const [name, type, body] of [
  ["JSON", "application/json", JSON.stringify(response)],
  ["evento final", "text/event-stream", "data: " + JSON.stringify({ type: "response.completed", response })],
  ["texto final", "text/event-stream", "data: " + JSON.stringify({ type: "response.output_text.done", text: structured })],
]) {
  test("organiza o relato recebido em " + name, async (t) => {
    t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      const payload = JSON.parse(String(init.body));
      assert.equal(payload.text.format.schema.properties.observacoes.items.additionalProperties, false);
      return new Response(body, {headers: {"Content-Type": type}});
    });
    assert.deepEqual(await organizeTranscript(phrase, "Sala"), [observation]);
  });
}
test("organização interrompida não fornece observações parciais", async (t) => {
  const body = "data: " + JSON.stringify({ type: "response.output_text.delta", delta: structured }) + "\n\n";
  t.mock.method(globalThis, "fetch", async () => new Response(body));
  await assert.rejects(organizeTranscript(phrase, "Sala"), VoiceProviderError);
});
