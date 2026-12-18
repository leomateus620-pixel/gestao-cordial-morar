import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import {
  createPresentationStore,
  cooldown,
  reservationLifetime,
  stateKey,
  type Selection,
} from "./presentation";

const day = 86_400_000;
const entry = Date.parse("2026-11-01T19:01:00-03:00");
const display = entry + 9 * 60_000;
function list(): Selection {
  return {
    id: randomUUID(),
    version: randomUUID(),
    ids: [randomUUID(), randomUUID(), randomUUID()],
    savedAt: display,
    profile: {
      filters: { tipo: "Casa", finalidade: "venda", precoMin: 200000, precoMax: 300000 },
      inferredBudget: false,
    },
  };
}

function browser() {
  // The lock double serializes callbacks by name, not by simulated tab or store instance.
  const tails = new Map<string, Promise<unknown>>();
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const locks = {
    request(name: string, options: LockOptions, work: () => unknown) {
      assert.equal(options.mode, "exclusive");
      const next = (tails.get(name) ?? Promise.resolve()).then(work);
      tails.set(
        name,
        next.catch(() => {}),
      );
      return next;
    },
  } as Pick<LockManager, "request">;
  let timestamp = entry;
  return {
    at: (time: number) => {
      timestamp = time;
    },
    tab: (brand: SiteBrand) =>
      createPresentationStore(brand, () => ({ storage, locks, now: () => timestamp })),
    entries,
    storage,
  };
}

for (const brand of ["cordial", "morar"] as const) {
  test(`${brand}: exit at 19:01, display at 19:10, same list and 30-day boundary`, async () => {
    const env = browser();
    const tab = env.tab(brand);
    const chosen = list();
    assert.equal(await tab.saved(), undefined);
    assert.equal(env.entries.has(stateKey(brand)), false);
    env.at(display - 2000);
    assert.equal(await tab.reserve(chosen.id, chosen.version), true);
    env.at(display);
    assert.equal(await tab.present(chosen, () => true, assert.fail), true);
    const next = list();
    for (const t of [display, display + 20 * 60_000, display + day, display + 30 * day - 1]) {
      env.at(t);
      const remounted = env.tab(brand);
      assert.equal(await remounted.reserve(next.id, next.version), false);
      assert.deepEqual((await remounted.saved())?.ids, chosen.ids);
    }
    assert.equal(cooldown, 30 * day);
    env.at(display + 30 * day);
    assert.equal(await tab.saved(), undefined);
    assert.equal(await tab.reserve(next.id, chosen.version), false);
    assert.equal(await tab.reserve(next.id, next.version, display + cooldown - 20_000), false);
    assert.equal(await tab.reserve(next.id, next.version, display + cooldown), true);
  });
}

test("two simultaneous tabs, expired reservation and late response do not present twice", async () => {
  const env = browser();
  const a = env.tab("cordial");
  const b = env.tab("cordial");
  const first = list();
  const second = list();
  assert.deepEqual(
    await Promise.all([a.reserve(first.id, first.version), b.reserve(second.id, second.version)]),
    [true, false],
  );
  env.at(entry + reservationLifetime);
  assert.equal(await b.reserve(second.id, second.version), true);
  await a.release(first.id);
  let displayed = 0;
  const reveal = () => {
    displayed++;
    return true;
  };
  assert.deepEqual(
    await Promise.all([
      a.present(first, reveal, assert.fail),
      b.present(second, reveal, assert.fail),
      b.present(second, reveal, assert.fail),
    ]),
    [false, true, false],
  );
  assert.equal(displayed, 1);
  assert.equal((await a.saved())?.id, second.id);
});

test("a hidden panel or quota failure rolls back before paint without starting the interval", async () => {
  const env = browser();
  const tab = env.tab("morar");
  const chosen = list();
  assert.equal(await tab.reserve(chosen.id, chosen.version), true);
  let rollbacks = 0;
  const hide = () => {
    rollbacks++;
  };
  assert.equal(await tab.present(chosen, () => false, hide), false);
  const write = env.storage.setItem;
  env.storage.setItem = () => {
    throw new Error("quota");
  };
  await assert.rejects(
    tab.present(chosen, () => true, hide),
    /quota/,
  );
  env.storage.setItem = write;
  assert.equal(rollbacks, 2);
  await tab.release(chosen.id);
  assert.equal(await tab.saved(), undefined);
  assert.equal(await tab.reserve(chosen.id, chosen.version), true);
});

test("manual save and clear cannot reset a display or cross brands", async () => {
  const env = browser();
  env.at(display);
  const c = env.tab("cordial");
  const m = env.tab("morar");
  const chosen = list();
  assert.equal(await c.remember(chosen), true);
  assert.equal(await c.remember(list()), false);
  assert.equal((await c.saved())?.id, chosen.id);
  assert.equal(await m.saved(), undefined);
  await c.clear();
  assert.equal(await c.reserve(chosen.id, chosen.version), true);
  assert.equal(await c.present(chosen, () => true, assert.fail), true);
  const other = list();
  assert.equal(await m.reserve(other.id, other.version), true);
  await c.clear();
  assert.equal(await c.saved(), undefined);
  assert.equal(await c.reserve(other.id, other.version), false);
  const serialized = env.entries.get(stateKey("cordial"))!;
  assert.ok(!serialized.includes("Casa"));
  assert.ok(!serialized.includes(chosen.ids[0]));
  assert.equal(await m.present(other, () => true, assert.fail), true);
  assert.equal((await m.saved())?.id, other.id);
  assert.equal((await c.saved())?.id, undefined);
});

for (const brand of ["cordial", "morar"] as const) {
  for (const old of [null, "denied", "granted"]) {
    test(`${brand}: recommendations need no opt-in (old preference ${old ?? "missing"})`, async () => {
      const env = browser();
      if (old) env.entries.set(`${brand}:recommendations:preference:v1`, old);
      env.at(display);
      const tab = env.tab(brand);
      const manual = list();
      assert.equal(await tab.remember(manual), true);
      assert.deepEqual((await tab.saved())?.ids, manual.ids);
      await tab.clear();
      assert.equal(await tab.saved(), undefined);
      const auto = list();
      assert.equal(await tab.reserve(auto.id, auto.version), true);
      assert.equal(await tab.present(auto, () => true, assert.fail), true);
      const again = list();
      env.at(display + cooldown - 1);
      assert.equal(await tab.reserve(again.id, again.version), false);
      await tab.clear();
      assert.equal(await tab.reserve(again.id, again.version), false);
      env.at(display + cooldown);
      assert.equal(await tab.reserve(again.id, again.version), true);
    });
  }
}

test("corrupt browser record and a profile with free text fail closed", async () => {
  const env = browser();
  const tab = env.tab("cordial");
  const chosen = list();
  chosen.profile.filters.q = "contato";
  await assert.rejects(tab.remember(chosen));
  assert.equal(await tab.saved(), undefined);
  env.entries.set(stateKey("cordial"), "{");
  await assert.rejects(tab.reserve(chosen.id, chosen.version));
  assert.equal(env.entries.get(stateKey("cordial")), "{");
});

test("controle do piloto não registra exibição nem renova os 30 dias", async () => {
  const env = browser();
  const a = env.tab("cordial"),
    b = env.tab("cordial");
  const selection = list();
  assert.equal(await a.reserve(selection.id, selection.version), true);
  const slot = await a.pilotSlot(selection.id);
  assert.ok(slot != null && slot >= 0 && slot < 100);
  assert.equal(await b.pilotSlot(randomUUID()), undefined);
  assert.equal(await a.holdOut(selection.id, () => true), true);
  assert.equal(await b.reserve(randomUUID(), randomUUID()), false);
  const state = JSON.parse(env.entries.get(stateKey("cordial"))!);
  assert.deepEqual(Object.keys(state).sort(), ["controlUntil", "pilot"]);
  env.at(entry + 31 * 60_000);
  const next = list();
  assert.equal(await b.reserve(next.id, next.version), true);
  assert.equal(await b.pilotSlot(next.id), slot);
  assert.deepEqual(JSON.parse(env.entries.get(stateKey("cordial"))!).pilot, state.pilot);
  assert.equal(await b.holdOut(next.id, () => true), true);
  env.at(entry + cooldown);
  assert.equal(await a.reserve(selection.id, selection.version), true);
  await a.pilotSlot(selection.id);
  assert.equal(JSON.parse(env.entries.get(stateKey("cordial"))!).pilot.until, entry + 2 * cooldown);
});
