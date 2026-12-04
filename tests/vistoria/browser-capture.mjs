// Run with tests/vistoria/vite.config.ts and Playwright on NODE_PATH.
// The application, IndexedDB, encoder and media controls are real. The media sources
// and the transcription response are supplied only to this local browser test.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const root = new URL(process.env.VISTORIA_CAPTURE_ORIGIN || "http://127.0.0.1:5176");
assert.equal(root.hostname, "127.0.0.1");
const evidence = process.env.VISTORIA_CAPTURE_IMAGES;
if (evidence) await mkdir(evidence, { recursive: true });
const fixturePhoto = resolve("tests/vistoria/fixtures/medidor-luz.png");

function localMedia() {
  const query = new URLSearchParams(location.search);
  window.fieldDevices = { mic: 0, camera: 0, stopped: 0, interrupt: () => {} };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia(constraints) {
        const stats = window.fieldDevices;
        if (constraints.audio) {
          stats.mic++;
          await new Promise((resolve) => setTimeout(resolve, 250));
          if (query.has("deny")) throw new DOMException("Bloqueado no teste", "NotAllowedError");
          const context = new AudioContext();
          await context.resume();
          const oscillator = context.createOscillator();
          const destination = context.createMediaStreamDestination();
          const gain = context.createGain();
          stats.setLevel = (level) => {
            gain.gain.value = level;
          };
          oscillator.connect(gain).connect(destination);
          oscillator.start();
          const track = destination.stream.getAudioTracks()[0];
          stats.interrupt = () => track.dispatchEvent(new Event("ended"));
          const stop = track.stop.bind(track);
          track.stop = () => {
            stop();
            stats.stopped++;
            oscillator.stop();
            void context.close();
          };
          return destination.stream;
        }
        stats.camera++;
        if (query.has("deny")) throw new DOMException("Bloqueada no teste", "NotAllowedError");
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d");
        function draw() {
          ctx.fillStyle = "#d4bfab";
          ctx.fillRect(0, 0, 640, 480);
          ctx.fillStyle = "#dbe1df";
          ctx.fillRect(0, 0, 640, 337);
          ctx.fillStyle = "#4b6363";
          ctx.fillRect(22, 55, 160, 282);
          ctx.fillStyle = "#dae3e1";
          ctx.fillRect(38, 73, 128, 246);
          ctx.fillStyle = "#163638";
          ctx.font = "20px sans-serif";
          ctx.fillText("Captura de teste", 235, 181);
        }
        draw();
        const stream = canvas.captureStream(10);
        const interval = setInterval(draw, 100);
        const track = stream.getVideoTracks()[0],
          stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          stats.stopped++;
          clearInterval(interval);
        };
        return stream;
      },
    },
  });
}

for (const [device, engine, descriptor, brand, kind] of [
  ["desktop", chromium, "Desktop Chrome", "cordial", "entrada"],
  ["android", chromium, "Pixel 7", "cordial", "entrada"],
  ["iphone", webkit, "iPhone 13", "morar", "saida"],
]) {
  test(
    device + " · captura, fila, revisão, destinos e recuperação",
    { timeout: 120000 },
    async () => {
      const browser = await engine.launch(engine === chromium ? { channel: "chrome" } : {});
      const context = await browser.newContext({ ...devices[descriptor], reducedMotion: "reduce" });
      try {
        await context.addInitScript(localMedia);
        const page = await context.newPage();
        page.on("pageerror", (error) => console.error("Página:", error.message));
        page.setDefaultTimeout(11000);
        let offline = false;
        async function setFieldOffline(value) {
          offline = value;
          if (engine === chromium) await context.setOffline(value);
          else {
            // WebKit's protocol offline switch also blocks reading local Blob URLs.
            // Disconnect HTTP here while retaining the device's local file system.
            await page.evaluate((offline) => {
              Object.defineProperty(navigator, "onLine", {
                configurable: true,
                get: () => !offline,
              });
              window.dispatchEvent(new Event(offline ? "offline" : "online"));
            }, value);
          }
        }
        let release;
        const responses = [];
        await page.route("**/*", async (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== root.origin || offline) return route.abort();
          if (url.pathname.endsWith("/voice-result")) {
            const reply = await new Promise((resolve) => {
              release = resolve;
            });
            responses.push(reply);
            return route.fulfill({ json: reply });
          }
          return route.continue();
        });
        const base = new URL("/tests/vistoria/preview.html", root);
        base.search = new URLSearchParams({
          state: "room",
          fieldQa: "1",
          voiceQa: "1",
          brand,
          kind,
        });
        await page.goto(base.href);
        const toolbar = page.getByRole("group", { name: "Ações do cômodo" });
        const btn = (locator, name) => locator.getByRole("button", { name, exact: true });
        const snap = async (target, file) => {
          if (evidence)
            await target.screenshot({
              path: resolve(evidence, file + ".jpg"),
              type: "jpeg",
              quality: 84,
            });
        };
        await toolbar.waitFor();
        await snap(toolbar, "vistoria-captura-depois-" + device);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await btn(toolbar, "Gravar áudio").click();
        await toolbar.getByText(/Aguardando permissão/).waitFor();
        await toolbar.getByText("Gravando · Sala").waitFor();
        assert.equal(
          await page.getByRole("button", { name: "Parar e salvar", exact: true }).count(),
          1,
        );
        assert.ok(await btn(toolbar, "Tirar foto").isDisabled());
        await toolbar.getByRole("timer").getByText("0:02").waitFor();
        await toolbar.locator(".inspection-recording-light canvas").first().waitFor();
        assert.equal(await page.evaluate(() => window.fieldDevices.mic), 1);
        // Verify the rendered intensity against the real Web Audio input.
        const glowReached = (loud) =>
          page.waitForFunction((loud) => {
            const beam = document.querySelector("[data-voice-beam]");
            if (!beam) return false;
            const property = Array.from(beam.style).find((p) => p.startsWith("--vb-glow-"));
            const value = property && Number(beam.style.getPropertyValue(property));
            return typeof value === "number" && (loud ? value > 0.65 : value < 0.2);
          }, loud);
        await glowReached(true);
        await snap(toolbar, "vistoria-gravando-" + device);
        await page.evaluate(() => window.fieldDevices.setLevel(0));
        await glowReached(false);
        if (device === "android" && process.env.VISTORIA_GLOW_FRAMES) {
          const frames = process.env.VISTORIA_GLOW_FRAMES;
          await mkdir(frames, { recursive: true });
          const panel = toolbar.locator(".inspection-recording");
          await panel.scrollIntoViewIfNeeded();
          for (let frame = 0; frame < 32; frame++) {
            if (frame === 3 || frame === 15)
              await page.evaluate(() => window.fieldDevices.setLevel(0.65));
            if (frame === 10 || frame === 24)
              await page.evaluate(() => window.fieldDevices.setLevel(0));
            await panel.screenshot({
              path: resolve(frames, String(frame).padStart(3, "0") + ".png"),
              scale: "css",
            });
            await new Promise((done) => setTimeout(done, 60));
          }
        }
        await page.evaluate(() => window.fieldDevices.setLevel(0.65));
        await glowReached(true);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await toolbar.locator(".inspection-recording-light").waitFor({ state: "detached" });
        assert.equal(await page.evaluate(() => window.fieldDevices.mic), 1);
        await setFieldOffline(true);
        await page.evaluate(() => window.fieldDevices.interrupt());
        await page
          .getByText("Aguardando envio", { exact: true })
          .waitFor()
          .catch(async (error) => {
            console.log(
              "Diagnóstico da captura",
              device,
              await page
                .locator("[role=status],[role=alert], [data-sonner-toast]")
                .allTextContents(),
              await page.evaluate(() => ({
                online: navigator.onLine,
                devices: window.fieldDevices.mic,
                stopped: window.fieldDevices.stopped,
              })),
            );
            throw error;
          });
        await page.getByText("Salvo neste aparelho", { exact: true }).last().waitFor();
        assert.equal(await page.getByRole("button", { name: "Parar e salvar" }).count(), 0);
        await btn(page, "Ouvir áudio").click();
        assert.match(await page.locator("audio").getAttribute("src"), /^blob:/);
        await setFieldOffline(false);
        await page.getByText("Transcrevendo…", { exact: true }).waitFor();
        release({ error: "Falha de transcrição no teste." });
        await page.getByText(/Não foi possível transcrever: Falha de transcrição/).waitFor();
        await btn(page, "Tentar de novo").click();
        await page.getByText("Transcrevendo…", { exact: true }).waitFor();
        release({ transcript: "Piso íntegro." });
        await page.getByText("Aguardando sua revisão", { exact: true }).waitFor();
        await page.getByText("Piso íntegro.", { exact: true }).first().waitFor();
        await snap(
          page
            .locator("li")
            .filter({ has: btn(page, "Ouvir áudio original") })
            .last(),
          "vistoria-revisao-" + device,
        );
        const edited = "Piso íntegro.\nA porta de entrada fecha corretamente.";
        if (device === "android") await setFieldOffline(true);
        const review = page.getByRole("textbox", { name: "Texto aprovado do relato" });
        await review.fill(edited);
        const approve = btn(page, "Aprovar relato");
        assert.ok(await approve.isEnabled(), "editar deve permitir aprovar o texto visível imediatamente");
        await approve.click();
        if (device === "android") {
          await page.getByText("Aprovação aguardando envio.", { exact: true }).waitFor();
          assert.equal(await page.getByText("Revisado", { exact: true }).count(), 0);
          await setFieldOffline(false);
        }
        await page.getByText("Revisado", { exact: true }).waitFor();
        assert.equal(responses.length, 2);
        const saved = () =>
          page.evaluate(
            (b) => JSON.parse(localStorage.getItem("fixture-vistoria-v2:rental:" + b)),
            brand,
          );
        assert.equal((await saved()).notes.length, 1);
        assert.equal((await saved()).notes[0].approved_text, edited);
        await page.getByText("Itens registrados neste cômodo").click();
        const item = page.locator("li[id^='item-']").first();
        const itemId = (await item.getAttribute("id")).slice(5);
        await item.getByRole("button").first().click();
        await btn(item, "Fotografar este item").click();
        const camera = page.getByRole("dialog", { name: "Câmera do app" });
        await camera.getByText("Item em Sala").waitFor();
        await camera.getByText("0 fotos deste item").waitFor();
        await btn(camera, "Tirar foto").waitFor();
        await setFieldOffline(true);
        await btn(camera, "Tirar foto").click();
        await camera.getByText("Salva neste aparelho · Aguardando envio").waitFor();
        await camera.getByText("1 foto deste item").waitFor();
        await snap(camera, "vistoria-camera-depois-" + device);
        await btn(camera, "Tirar foto").click();
        await camera.getByText("2 fotos deste item").waitFor();
        await btn(camera, "Voltar ao cômodo").click();
        assert.ok(await page.evaluate(() => window.fieldDevices.stopped >= 2));
        await setFieldOffline(false);
        await page.waitForFunction(
          (b) =>
            JSON.parse(localStorage.getItem("fixture-vistoria-v2:rental:" + b)).media.length === 2,
          brand,
        );
        assert.ok(
          (await saved()).media.every((m) => m.item_id === itemId && m.time_source === "captura"),
        );
        await btn(toolbar, "Usar cômodo inteiro").click();
        await btn(toolbar, "Tirar foto").click();
        await camera.getByText("0 fotos do cômodo inteiro").waitFor();
        const filePromise = page.waitForEvent("filechooser");
        await btn(camera, "Usar câmera do celular").click();
        const native = await filePromise;
        assert.equal(await native.element().getAttribute("capture"), "environment");
        await native.setFiles(fixturePhoto);
        await page.waitForFunction(
          (b) =>
            JSON.parse(localStorage.getItem("fixture-vistoria-v2:rental:" + b)).media.length === 3,
          brand,
        );
        const gallery = page.waitForEvent("filechooser");
        await btn(toolbar, "Adicionar fotos").click();
        const picker = await gallery;
        assert.ok(picker.isMultiple());
        await picker.setFiles(fixturePhoto);
        await page.waitForFunction(
          (b) =>
            JSON.parse(localStorage.getItem("fixture-vistoria-v2:rental:" + b)).media.length === 4,
          brand,
        );
        const media = (await saved()).media;
        assert.equal(media[2].item_id, null);
        assert.equal(media[3].time_source, "importacao");
        assert.equal(new Set(media.map((m) => m.client_key)).size, 4);
        await page.reload();
        await toolbar.waitFor();
        await page.getByText("Revisado", { exact: true }).waitFor();
        assert.equal((await saved()).notes[0].transcript_original, "Piso íntegro.");
        assert.equal(await review.inputValue(), edited);
        assert.equal((await saved()).notes[0].approved_text, edited);
        assert.equal((await saved()).media.length, 4);
        await page.goto(base.href + "&deny=1");
        await btn(toolbar, "Gravar áudio").click();
        await page
          .getByRole("alert")
          .filter({ hasText: /Permissão do microfone negada/ })
          .waitFor();
        await btn(toolbar, "Tirar foto").click();
        await camera.getByText(/bloqueou a câmera/).waitFor();
        await btn(camera, "Escolher da galeria").waitFor();
        await btn(camera, "Voltar ao cômodo").click();
        assert.equal((await saved()).notes.length, 1);
      } finally {
        await browser.close();
      }
    },
  );
}
