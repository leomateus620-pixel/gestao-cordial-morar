import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { readExternalInspectionPdf } from "../../src/lib/rentals/external-inspection.server";
import { EXTERNAL_INSPECTION_MAX_BYTES } from "../../src/lib/rentals/external-inspection";
import { rentalDatabase } from "./database";
import { otherId, userId } from "../vistoria/database";

const rental = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const hash = "a".repeat(64);
const today = "2026-11-01";
const originalBytes = async () => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Termo externo ficticio");
  return new Uint8Array(await doc.save());
};

test("valida PDF real e preserva os bytes inclusive no retry", async () => {
  const original = await originalBytes();
  const file = new Blob([original]);
  const first = await readExternalInspectionPdf(file);
  assert.deepEqual(first.bytes, original);
  assert.equal((await readExternalInspectionPdf(file)).sha, first.sha);
  await assert.rejects(
    readExternalInspectionPdf(new Blob(["%PDF-1.7\nfalso\n%%EOF"])),
    /PDF válido/,
  );
  await assert.rejects(readExternalInspectionPdf(new Blob()), /até 5 MB/);
  await assert.rejects(
    readExternalInspectionPdf(new Blob([new Uint8Array(EXTERNAL_INSPECTION_MAX_BYTES + 1)])),
    /até 5 MB/,
  );
});

async function seedRental(
  db: Awaited<ReturnType<typeof rentalDatabase>>,
  id: string,
  brand: string,
  model = brand,
) {
  const property = (
    await db.query<{ id: string }>(
      `insert into rental_properties(brand,apelido,tipo,logradouro,created_by)
      values($1,'Imóvel fictício','casa','Rua de Teste',$2) returning id`,
      [brand, userId],
    )
  ).rows[0].id;
  const tenant = (
    await db.query<{ id: string }>(
      "insert into rental_tenants(nome,telefone,created_by) values('Pessoa fictícia','55000000000',$1) returning id",
      [userId],
    )
  ).rows[0].id;
  await db.query(
    `insert into rental_contracts(id,brand,property_id,tenant_id,valor_mensal,
    data_inicio,data_fim,dia_vencimento,status,created_by,template_options)
    values($1,$2,$3,$4,657.39,'2024-01-01','2028-01-01',10,'ativo',$5,$6)`,
    [id, brand, property, tenant, userId, { modelBrand: model }],
  );
  const path = `${id}/contrato-original.pdf`;
  await addObject(db, path);
  const rev = (
    await db.query<{ rev: string }>("select rental_contract_data_revision($1) rev", [id])
  ).rows[0].rev;
  await db.query(
    `insert into rental_contract_documents(contract_id,file_path,file_name,category,review_revision,reviewed_at,reviewed_by)
    values($1,$2,'Contrato fictício','contrato_aluguel',$3,now(),$4)`,
    [id, path, rev, userId],
  );
  return { property, rev };
}
async function addObject(db: Awaited<ReturnType<typeof rentalDatabase>>, path: string) {
  return db.query("insert into storage.objects(bucket_id,name) values('rental-documents',$1)", [
    path,
  ]);
}
function sourcePath(id: string, kind: string, sha = hash) {
  return `${id}/vistorias-externas/${kind}-${sha}.pdf`;
}
async function confirm(
  db: Awaited<ReturnType<typeof rentalDatabase>>,
  options: {
    rentalId: string;
    rev: string;
    agency?: string;
    actor?: string;
    kind?: string;
    path?: string;
    draft?: string;
    revision?: number;
    sha?: string;
    source?: string;
  },
) {
  const kind = options.kind ?? "entrada";
  const sha = options.sha ?? hash;
  return (
    await db.query<{ result: { id: string; version: number } }>(
      "select rental_confirm_external_inspection($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) result",
      [
        options.actor ?? userId,
        options.rentalId,
        kind,
        options.agency ?? "cordial",
        options.draft ?? null,
        options.revision ?? null,
        options.rev,
        options.source ?? null,
        options.path ?? sourcePath(options.rentalId, kind, sha),
        "Original fictício.pdf",
        100,
        sha,
        today,
      ],
    )
  ).rows[0].result;
}

test("conferência transacional reutiliza um rascunho e protege a cópia de Anexos", async (t) => {
  const db = await rentalDatabase(t);
  const rentalId = rental(1);
  const { property, rev } = await seedRental(db, rentalId, "cordial");
  await addObject(db, sourcePath(rentalId, "saida"));
  await assert.rejects(confirm(db, { rentalId, rev, kind: "saida" }), /entrada/);
  await assert.rejects(confirm(db, { rentalId, rev }), /armazenamento privado/);
  const draft = rental(3);
  await db.query(
    `insert into inspections(id,rental_contract_id,rental_property_id,kind,rental_kind,agency,
     responsible_id,created_by,property_snapshot) values($1,$2,$3,'entrada','entrada','cordial',$4,$4,'{}')`,
    [draft, rentalId, property, userId],
  );
  await db.query("insert into inspection_rooms(inspection_id,name) values($1,'Cômodo fictício')", [
    draft,
  ]);
  const revision = (
    await db.query<{ revision: number }>("select revision from inspections where id=$1", [draft])
  ).rows[0].revision;
  const path = `${rentalId}/anexo.pdf`;
  await addObject(db, path);
  const source = (
    await db.query<{ id: string }>(
      `insert into rental_contract_documents(contract_id,file_path,file_name,category)
      values($1,$2,'Ficha fictícia','termo_vistoria') returning id`,
      [rentalId, path],
    )
  ).rows[0].id;
  await assert.rejects(
    confirm(db, { rentalId, rev, path, source, draft, revision: revision + 1 }),
    /rascunho mudou/,
  );
  await assert.rejects(
    confirm(db, { rentalId, rev, path, source, draft, revision, actor: otherId }),
    /sem acesso/,
  );
  const options = { rentalId, rev, path, source, draft, revision };
  const importResults = await Promise.all([confirm(db, options), confirm(db, options)]);
  assert.deepEqual(importResults, [
    { id: draft, version: 1 },
    { id: draft, version: 1 },
  ]);
  const [doc] = (
    await db.query(
      "select snapshot,origin,external_inspected_on::text as day,created_by from inspection_documents where inspection_id=$1",
      [draft],
    )
  ).rows;
  assert.deepEqual(doc, { snapshot: null, origin: "externo", day: today, created_by: userId });
  assert.equal(
    (await db.query("select id from inspection_rooms where inspection_id=$1", [draft])).rows.length,
    1,
  );
  assert.equal(
    (
      await db.query(
        "select id from inspection_events where event='termo_externo_conferido' and inspection_id=$1",
        [draft],
      )
    ).rows.length,
    1,
  );
  await assert.rejects(
    db.query("delete from storage.objects where name=$1", [path]),
    /foreign key/,
  );
  await assert.rejects(
    db.query("delete from rental_contract_documents where id=$1", [source]),
    /foreign key/,
  );
  await assert.rejects(
    db.query("select inspection_reopen($1,$2,'teste')", [draft, revision + 1]),
    /Termo externo conferido/,
  );
  const exit = await confirm(db, { rentalId, rev, kind: "saida" });
  assert.deepEqual(
    (await db.query("select entry_inspection_id from inspections where id=$1", [exit.id])).rows,
    [{ entry_inspection_id: draft }],
  );
  await db.exec("set role authenticated");
  await assert.rejects(confirm(db, options), /permission denied/);
  await db.exec(`select set_config('request.jwt.claim.sub','${otherId}',false)`);
  assert.equal(
    (await db.query("select id from inspection_documents where inspection_id=$1", [draft])).rows
      .length,
    0,
  );
});

test("valida a revisão e agencia de Cordial, Morar e ambas, sem cômodos fictícios", async (t) => {
  const db = await rentalDatabase(t);
  for (const [n, brand, agency] of [
    [10, "cordial", "cordial"],
    [11, "morar", "morar"],
    [12, "ambas", "morar"],
  ] as const) {
    const rentalId = rental(n);
    const { rev } = await seedRental(db, rentalId, brand, agency);
    await db.exec("select set_config('test.morar','off',false)");
    await addObject(db, sourcePath(rentalId, "entrada"));
    const other = agency === "cordial" ? "morar" : "cordial";
    await assert.rejects(confirm(db, { rentalId, rev, agency: other }), /sem acesso/);
    if (agency === "morar")
      await assert.rejects(confirm(db, { rentalId, rev, agency }), /sem acesso/);
    await db.exec("select set_config('test.morar','on',false)");
    await assert.rejects(
      confirm(db, { rentalId, rev: "revisão diferente", agency }),
      /revisão atual/,
    );
    await db.exec("set role authenticated");
    assert.equal(
      (
        await db.query("select name from storage.objects where name=$1", [
          sourcePath(rentalId, "entrada"),
        ])
      ).rows.length,
      0,
    );
    await db.exec("reset role");
    const term = await confirm(db, { rentalId, rev, agency });
    const secondHash = "b".repeat(64);
    await addObject(db, sourcePath(rentalId, "entrada", secondHash));
    await assert.rejects(
      confirm(db, { rentalId, rev, agency, sha: secondHash }),
      /Já existe um termo/,
    );
    assert.equal(
      (await db.query("select id from inspection_rooms where inspection_id=$1", [term.id])).rows
        .length,
      0,
    );
  }
});

test("dois originais concorrentes deixam apenas uma versão vinculada", async (t) => {
  const db = await rentalDatabase(t);
  const rentalId = rental(15);
  const { rev } = await seedRental(db, rentalId, "cordial");
  const candidates = [hash, "b".repeat(64)];
  for (const sha of candidates) await addObject(db, sourcePath(rentalId, "entrada", sha));
  const results = await Promise.allSettled(
    candidates.map((sha) => confirm(db, { rentalId, rev, sha })),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const [term] = (
    await db.query<{ id: string; sha256: string }>(
      `select i.id,d.sha256 from inspections i
    join inspection_documents d on d.inspection_id=i.id where i.rental_contract_id=$1`,
      [rentalId],
    )
  ).rows;
  assert.ok(candidates.includes(term.sha256));
  await db.exec("set role authenticated");
  const visible = (
    await db.query("select name from storage.objects where name like $1", [
      `${rentalId}/vistorias-externas/%`,
    ])
  ).rows;
  assert.deepEqual(visible, [{ name: sourcePath(rentalId, "entrada", term.sha256) }]);
});

test("registro de recibo preserva as vias históricas, competência, escopo e idempotência", async (t) => {
  const db = await rentalDatabase(t);
  const id = rental(20);
  await seedRental(db, id, "ambas", "cordial");
  const path = `${id}/recibos/2026-11-123-a1.pdf`;
  await addObject(db, path);
  const register = (valores: object, actor = userId) =>
    db.query("select rental_register_checked_receipt($1,$2,'2026-11',$3,'Recibo.pdf',$4) result", [
      actor,
      id,
      path,
      valores,
    ]);
  const valores = {
    brand: "cordial",
    condominio: 263.08,
    totalPagar: 897.59,
    totalReceber: 568.77,
    condominioDestino: "reter_boleto",
    competencia: "2026-11",
  };
  await assert.rejects(register({ ...valores, condominioDestino: undefined }), /Escolha o destino/);
  await assert.rejects(register({ ...valores, competencia: "2026-10" }), /competência/);
  await assert.rejects(register(valores, otherId), /sem acesso/);
  await assert.rejects(register({ ...valores, brand: "morar" }), /sem acesso/);
  const [first, second] = await Promise.all([register(valores), register(valores)]);
  assert.deepEqual(first.rows, second.rows);
  await assert.rejects(register({ ...valores, totalReceber: 831.85 }), /outros valores/);
  await db.exec("set role authenticated");
  await assert.rejects(register(valores), /permission denied/);
  const rows = (await db.query("select valores from rental_emissions where contract_id=$1", [id]))
    .rows;
  assert.deepEqual(rows, [{ valores }]);
});
