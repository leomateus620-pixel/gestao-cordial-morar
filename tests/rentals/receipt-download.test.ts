import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readInternalReceiptDownload,
  readTenantReceiptDownload,
} from "../../src/lib/rentals/receipt-download.server";
import { otherId, userId } from "../vistoria/database";
import { receiptDownloadFixture } from "./receipt-download-db";
import { printedTenant } from "./receipt-download-fixture";

test("download de recibo respeita RLS, locação, competência, marca e arquivo original", async (t) => {
  const { db, client, records, storageReads } = await receiptDownloadFixture(t);
  const count = () =>
    db.query("select id, file_path, valores from rental_emissions order by competencia");
  const before = await count();
  for (const record of records) {
    const scope = {
      emissionId: record.id,
      contractId: record.contract_id,
      competencia: record.competencia,
    };
    const readsBeforeTenant = storageReads();
    if (record.tenantDownloadAvailable) {
      const model = await readTenantReceiptDownload(client, userId, scope);
      assert.equal(model.brand, record.brand);
      assert.equal(model.tenant, printedTenant);
      assert.equal(model.totalPagar, 897.59);
    } else {
      await assert.rejects(readTenantReceiptDownload(client, userId, scope), /dados arquivados/);
    }
    assert.equal(storageReads(), readsBeforeTenant);
    const received = await readInternalReceiptDownload(client, userId, scope);
    assert.equal(received.headers.get("cache-control"), "private, no-store");
    assert.match(received.headers.get("content-disposition") ?? "", /attachment/);
    assert.deepEqual(new Uint8Array(await received.arrayBuffer()), record.original);
  }
  const [cordial, morar] = records;
  const scope = {
    emissionId: morar.id,
    contractId: morar.contract_id,
    competencia: morar.competencia,
  };
  const internalReads = storageReads();
  await assert.rejects(
    readInternalReceiptDownload(client, userId, { ...scope, competencia: cordial.competencia }),
    /competência/,
  );
  await assert.rejects(
    readTenantReceiptDownload(client, userId, { ...scope, contractId: otherId }),
    /sem acesso/,
  );
  await db.exec("select set_config('test.morar','off',false)");
  await assert.rejects(readTenantReceiptDownload(client, userId, scope), /imobiliária/);
  await assert.rejects(readInternalReceiptDownload(client, userId, scope), /imobiliária/);
  await db.exec(`select set_config('request.jwt.claim.sub','${otherId}',false)`);
  await assert.rejects(readInternalReceiptDownload(client, otherId, scope), /sem acesso/);
  await db.exec(`select set_config('request.jwt.claim.sub','${userId}',false)`);
  assert.equal(storageReads(), internalReads);
  assert.deepEqual((await count()).rows, before.rows);

  // A legacy registry entry with a link but no private original stays unavailable.
  await db.exec("reset role");
  await db.query(
    "update rental_emissions set file_path=null, external_url='https://example.invalid/recibo.pdf' where id=$1",
    [cordial.id],
  );
  await db.exec("set role authenticated");
  await assert.rejects(
    readInternalReceiptDownload(client, userId, {
      emissionId: cordial.id,
      contractId: cordial.contract_id,
      competencia: cordial.competencia,
    }),
    /armazenamento privado/,
  );
  assert.equal(storageReads(), internalReads);
});
