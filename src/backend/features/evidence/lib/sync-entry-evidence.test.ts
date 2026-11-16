import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { prodiTable } from '../../../db/tables/prodi.table';
import { fileTable } from '../../../db/tables/file.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { DomainError } from '../../../shared/domain-error';
import { syncEntryEvidence } from './sync-entry-evidence';

const db = getTestDb();
const ENTITY_ID = '99999999-8888-7777-6666-555555555555';

let prodiId: string;
let otherProdiId: string;
let actorId: string;

async function makeFile(ownerProdiId: string, name: string): Promise<string> {
  const [row] = await db
    .insert(fileTable)
    .values({ prodiId: ownerProdiId, storageKey: `${ownerProdiId}/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 10, sha256: randomUUID(), uploadedBy: actorId })
    .returning({ id: fileTable.id });
  return row!.id;
}

async function linkedFileIds(slot: string): Promise<string[]> {
  const rows = await db
    .select({ fileId: evidenceLinkTable.fileId })
    .from(evidenceLinkTable)
    .where(and(eq(evidenceLinkTable.entityType, 'tridharma'), eq(evidenceLinkTable.entityId, ENTITY_ID), eq(evidenceLinkTable.slot, slot)));
  return rows.map((row) => row.fileId);
}

function sync(fileIds: string[], slot = 'bukti') {
  return db.transaction((tx) => syncEntryEvidence(tx, { prodiId, entityType: 'tridharma', entityId: ENTITY_ID, slot, fileIds, actorId }));
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id, fakultasId: prodiTable.fakultasId }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [other] = await db.insert(prodiTable).values({ fakultasId: prodi!.fakultasId, kode: 'LAIN', nama: 'Prodi Lain', jenjang: 'sarjana' }).onConflictDoNothing().returning({ id: prodiTable.id });
  otherProdiId = other?.id ?? (await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'LAIN')).limit(1))[0]!.id;
  actorId = await createTestUserRow({ name: 'Penyunting' });
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
});

describe('syncEntryEvidence', () => {
  it('inserts links for a first save', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    const b = await makeFile(prodiId, 'b.pdf');

    await sync([a, b]);

    const links = await db.select({ fileId: evidenceLinkTable.fileId }).from(evidenceLinkTable);
    expect(links.map((row) => row.fileId).sort()).toEqual([a, b].sort());
  });

  it('removes links no longer in the list and keeps the rest', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    const b = await makeFile(prodiId, 'b.pdf');
    await sync([a, b]);

    await sync([b]);

    const links = await db.select({ fileId: evidenceLinkTable.fileId }).from(evidenceLinkTable);
    expect(links.map((row) => row.fileId)).toEqual([b]);
  });

  it('clears every link for an empty list', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    await sync([a]);

    await sync([]);

    expect(await db.select().from(evidenceLinkTable)).toHaveLength(0);
  });

  it('never deletes the file itself when unlinking', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    await sync([a]);
    await sync([]);

    expect(await db.select().from(fileTable)).toHaveLength(1);
  });

  it('is idempotent', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    await sync([a]);
    await sync([a]);

    expect(await db.select().from(evidenceLinkTable)).toHaveLength(1);
  });

  it('ignores duplicate ids in the input', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    await sync([a, a, a]);

    expect(await db.select().from(evidenceLinkTable)).toHaveLength(1);
  });

  it('keeps slots independent', async () => {
    const a = await makeFile(prodiId, 'a.pdf');
    const b = await makeFile(prodiId, 'b.pdf');

    await sync([a], 'dokumen_spmi');
    await sync([b], 'laporan_audit');

    expect(await linkedFileIds('dokumen_spmi')).toEqual([a]);
    expect(await linkedFileIds('laporan_audit')).toEqual([b]);

    // Clearing one slot must leave the other alone.
    await sync([], 'dokumen_spmi');
    expect(await linkedFileIds('dokumen_spmi')).toEqual([]);
    expect(await linkedFileIds('laporan_audit')).toEqual([b]);
  });

  it('refuses a file belonging to another prodi', async () => {
    const foreign = await makeFile(otherProdiId, 'asing.pdf');
    await expect(sync([foreign])).rejects.toBeInstanceOf(DomainError);
  });

  it('refuses an unknown file id', async () => {
    await expect(sync(['11111111-2222-3333-4444-555555555555'])).rejects.toBeInstanceOf(DomainError);
  });
});
