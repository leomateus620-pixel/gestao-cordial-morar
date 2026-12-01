import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { rentalDatabase } from "./database";
import { otherId, userId } from "../vistoria/database";

const contract = "71000000-0000-4000-8000-000000000001";
const prop = "71000000-0000-4000-8000-000000000002";
const tenant = "71000000-0000-4000-8000-000000000003";
const insp = "71000000-0000-4000-8000-000000000004";
const room = "71000000-0000-4000-8000-000000000005";

async function setup(t: import("node:test").TestContext) {
  const db = await rentalDatabase(t);
  await db.exec(`
    ALTER TABLE rental_nfse_emissions ADD COLUMN contract_id uuid REFERENCES rental_contracts(id) ON DELETE RESTRICT;
    CREATE TABLE rental_boletos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES rental_contracts(id) ON DELETE RESTRICT);
    CREATE TABLE rental_payouts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES rental_contracts(id));
    CREATE TABLE rental_nfse_service_references(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid REFERENCES rental_contracts(id) ON DELETE RESTRICT);
    CREATE TABLE IF NOT EXISTS rental_drive_folders(contract_id uuid PRIMARY KEY REFERENCES rental_contracts(id) ON DELETE CASCADE, folder_id text);
    CREATE TABLE IF NOT EXISTS rental_drive_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid REFERENCES rental_contracts(id) ON DELETE SET NULL, document_id uuid, user_id uuid, action text, result text, destination text, error text, created_at timestamptz DEFAULT now());
  `);
  await db.exec(await readFile(process.env["CG11_SQL"] ?? new URL("../../drizzle/migrations/0128_rental_contract_safe_delete.sql", import.meta.url), "utf8"));
  await db.exec(`SET session_replication_role = replica;
    INSERT INTO rental_properties(id,created_by,apelido,logradouro,numero,bairro,brand) VALUES('${prop}','${userId}','Casa teste','Rua José Bonifácio','1723','Central','morar');
    INSERT INTO rental_tenants(id,created_by,nome) VALUES('${tenant}','${userId}','Locatário Teste');
    INSERT INTO rental_contracts(id,created_by,property_id,tenant_id,valor_mensal,data_inicio,data_fim,dia_vencimento,brand)
      VALUES('${contract}','${userId}','${prop}','${tenant}',1400,'2026-11-24','2027-11-24',10,'cordial');
    INSERT INTO rental_contract_tenants(contract_id,tenant_id,is_primary) VALUES('${contract}','${tenant}',true);
    INSERT INTO rental_contract_documents(contract_id,file_path,file_name,mime_type,size_bytes,uploaded_by,category,drive_file_id)
      VALUES('${contract}','${contract}/anexo.pdf','anexo.pdf','application/pdf',10,'${userId}','outro','drive-1');
    INSERT INTO rental_emissions(contract_id,tipo,competencia,status,file_path,created_by) VALUES('${contract}','recibo','2026-11','emitido','${contract}/recibo.pdf','${userId}');
    INSERT INTO inspections(id,property_id,kind,responsible_id,created_by,inspected_at,rental_contract_id,rental_kind,rental_property_id,agency,property_snapshot)
      VALUES('${insp}',NULL,'entrada','${userId}','${userId}',now(),'${contract}','entrada','${prop}','cordial','{}');
    INSERT INTO inspection_rooms(id,inspection_id,name) VALUES('${room}','${insp}','Sala');
    INSERT INTO inspection_media(inspection_id,room_id,client_key,storage_path,mime,size_bytes,created_by)
      VALUES('${insp}','${room}','chave_foto_0001','${insp}/${room}/chave_foto_0001','image/jpeg',10,'${userId}');
    SET session_replication_role = origin;
    SELECT set_config('test.role','secretaria',false);`);
  return db;
}
const as = (db: any, actor: string, role: string) =>
  db.exec(`SELECT set_config('request.jwt.claim.sub','${actor}',false), set_config('test.role','${role}',false)`);
const del = (db: any, actor = userId, allow = false) =>
  db.query(`SELECT rental_contract_delete_cascade($1,$2,$3) r`, [contract, actor, allow]);
const count = async (db: any, sql: string) => Number((await db.query(sql)).rows[0].n);

test("pasta com vistoria em andamento, anexo e recibo é removida por completo, sem órfãos e com auditoria", async (t) => {
  const db = await setup(t);
  const impact = (await db.query(`SELECT rental_contract_deletion_impact($1,$2) r`, [contract, userId])).rows[0].r;
  assert.deepEqual([impact.allowed, impact.blocks, impact.documents, impact.emissions, impact.open_inspections], [true, [], 1, 1, 1]);
  const r = (await del(db)).rows[0].r;
  assert.equal(r.deleted, true);
  assert.deepEqual(r.storage["inspection-media"], [`${insp}/${room}/chave_foto_0001`]);
  assert.deepEqual(r.drive.files, ["drive-1"]);
  for (const [tbl, where] of [
    ["rental_contracts", `id='${contract}'`], ["inspections", `id='${insp}'`], ["inspection_rooms", `id='${room}'`],
    ["inspection_media", `inspection_id='${insp}'`], ["rental_contract_documents", `contract_id='${contract}'`],
    ["rental_emissions", `contract_id='${contract}'`], ["rental_contract_tenants", `contract_id='${contract}'`],
    ["rental_properties", `id='${prop}'`], ["rental_tenants", `id='${tenant}'`],
  ] as const)
    assert.equal(await count(db, `SELECT count(*) n FROM ${tbl} WHERE ${where}`), 0, tbl);
  const log = (await db.query(`SELECT action,result,destination FROM rental_drive_audit_log`)).rows[0];
  assert.equal(log.action, "contract_delete");
  assert.doesNotMatch(log.destination, /Locatário|José|1723/);
});

for (const [label, sql, code] of [
  ["boleto", `INSERT INTO rental_boletos(contract_id) VALUES('${contract}')`, "boleto"],
  ["NFS-e", `INSERT INTO rental_nfse_emissions(id,contract_id) VALUES(gen_random_uuid(),'${contract}')`, "nfse"],
  ["repasse", `INSERT INTO rental_payouts(contract_id) VALUES('${contract}')`, "repasse"],
] as const) {
  test(`recusa e preserva tudo quando há ${label}`, async (t) => {
    const db = await setup(t);
    await db.exec(sql);
    await assert.rejects(del(db), new RegExp(`rental_delete:blocked:.*${code}`));
    assert.equal(await count(db, `SELECT count(*) n FROM inspections WHERE id='${insp}'`), 1);
    assert.equal(await count(db, `SELECT count(*) n FROM rental_contracts WHERE id='${contract}'`), 1);
  });
}

test("perfil sem permissão é recusado", async (t) => {
  const db = await setup(t);
  await as(db, otherId, "secretaria");
  await assert.rejects(del(db, otherId), /rental_delete:forbidden/);
  assert.equal(await count(db, `SELECT count(*) n FROM rental_contracts WHERE id='${contract}'`), 1);
});

test("vistoria com termo: bloqueada para secretária, admin precisa confirmar", async (t) => {
  const db = await setup(t);
  await db.exec(`SET session_replication_role = replica; UPDATE inspections SET status='concluida'; SET session_replication_role = origin;`);
  await assert.rejects(del(db), /blocked:.*vistoria_registrada/);
  await as(db, otherId, "admin");
  await assert.rejects(del(db, otherId), /confirm_signed/);
  assert.equal((await del(db, otherId, true)).rows[0].r.deleted, true);
});

test("imóvel e locatário com outro contrato são preservados", async (t) => {
  const db = await setup(t);
  await db.exec(`SET session_replication_role = replica;
    INSERT INTO rental_contracts(id,created_by,property_id,tenant_id,valor_mensal,data_inicio,data_fim,dia_vencimento,brand,status)
    VALUES(gen_random_uuid(),'${userId}','${prop}','${tenant}',1,'2025-01-01','2026-01-01',5,'cordial','encerrado');
    UPDATE rental_contracts SET status='encerrado' WHERE id<>'${contract}' AND property_id='${prop}';
    SET session_replication_role = origin;`);
  const r = (await del(db)).rows[0].r;
  assert.deepEqual([r.property_removed, r.tenants_removed], [false, 0]);
  assert.equal(await count(db, `SELECT count(*) n FROM rental_properties WHERE id='${prop}'`), 1);
});
