import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { inspectionKeyProblem, keysSchema, parseInspectionInput } from "./inspection-keys";
import { DraftController } from "./draft-controller";
import { conflictingFields, mergeDraft } from "./draft-model";

const creation = z.object({ keys: keysSchema });
const update = z.object({ patch: creation.partial() });
const keysOf = (size: number) => [{ descricao: "á".repeat(size), quantidade: 2 }];

test("criação e edição aceitam descrições até 4000, inclusive acima do antigo limite", () => {
  for (const size of [120, 121, 500, 4000]) {
    const keys = keysOf(size);
    assert.deepEqual(parseInspectionInput(creation, { keys }).keys, keys);
    assert.deepEqual(parseInspectionInput(update, { patch: { keys } }).patch.keys, keys);
    assert.equal(inspectionKeyProblem(keys), null);
  }
  const keys = [...keysOf(120), ...keysOf(4001)];
  assert.throws(
    () => parseInspectionInput(update, { patch: { keys } }),
    /Chaves e controles, item 2.*4000 caracteres/,
  );
  assert.throws(() => parseInspectionInput(creation, { keys }), /item 2.*4000/);
  assert.match(inspectionKeyProblem(keysOf(0))!.message, /descrição/);
  assert.match(
    inspectionKeyProblem([{ descricao: "Chave", quantidade: 100 }])!.message,
    /quantidade/,
  );
  assert.match(inspectionKeyProblem(Array(31).fill(keys[0]))!.message, /30 itens/);
});

test("a retomada envia a descrição integral e só remove o rascunho após confirmação", async () => {
  const scope = {
    userId: "s",
    inspectionId: "7",
    roomId: null,
    entity: "inspection" as const,
    entityId: "7",
  };
  const keys = keysOf(500);
  const entry = mergeDraft(undefined, scope, { keys: keysOf(1), revision: 8 }, { keys });
  const events: string[] = [];
  const c = new DraftController(
    {
      put: async () => {},
      remove: async (key, generation) => {
        assert.equal(key, entry.key);
        assert.equal(generation, entry.generation);
        events.push("remove");
      },
    },
    async (e) => {
      const sent = parseInspectionInput(update, { patch: e.patch });
      assert.deepEqual(sent.patch.keys, keys);
      events.push("save");
      return 9;
    },
    () => true,
  );
  c.hydrate([entry]);
  await c.flush();
  c.stop();
  assert.deepEqual(events, ["save", "remove"]);
  assert.deepEqual(c.snapshot(), {});
});

test("a edição seguinte reconhece apenas o ajuste de espaços da gravação anterior", () => {
  const entry = mergeDraft(
    undefined,
    { userId: "s", inspectionId: "7", roomId: null, entity: "inspection", entityId: "7" },
    { keys: [{ descricao: "Porta ", quantidade: 1 }] },
    { keys: [{ descricao: "Porta principal", quantidade: 1 }] },
  );
  assert.deepEqual(conflictingFields(entry, { keys: [{ descricao: "Porta", quantidade: 1 }] }), []);
  assert.deepEqual(conflictingFields(entry, { keys: [{ descricao: "Porta", quantidade: 2 }] }), ["keys"]);
});
