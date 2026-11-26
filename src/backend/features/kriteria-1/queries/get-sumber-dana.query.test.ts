import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getSumberDanaQuery } = await import('./get-sumber-dana.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let otherProdiId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-dana-gsd', email: 'kaprodi-dana-gsd@test.local', name: 'Kaprodi Dana GSD' });

  const [fakultas] = await db.select({ id: fakultasTable.id }).from(fakultasTable).limit(1);
  const [otherProdi] = await db
    .insert(prodiTable)
    .values({ nama: 'Prodi Lain GSD', kode: 'LAIN-GSD', fakultasId: fakultas!.id, jenjang: 'S1' })
    .returning({ id: prodiTable.id });
  otherProdiId = otherProdi!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-dana-gsd' });

  getSessionUser.mockResolvedValue(actor('kaprodi-dana-gsd', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(prodiTable).where(eq(prodiTable.id, otherProdiId));
});

describe('getSumberDanaQuery', () => {
  it('returns the row with its years and evidence files', async () => {
    const [row] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Internal', status: 'draft' }).returning({ id: danaTable.id });
    await db.insert(danaTahunTable).values({ danaId: row!.id, academicYearId: tsYearId, amountRp: 1_000_000 });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'y', uploadedBy: 'kaprodi-dana-gsd' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'dana', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-dana-gsd' });

    const detail = await getSumberDanaQuery(row!.id);

    expect(detail).toMatchObject({
      id: row!.id,
      kategoriId: null,
      labelCustom: 'Hibah Internal',
      years: { [tsYearId]: 1_000_000 },
      status: 'draft',
      rowVersion: 1,
    });
    expect(detail?.buktiFiles).toEqual([{ id: file!.id, name: 'bukti.pdf', size: 10, mime: 'application/pdf' }]);
  });

  it('returns null for an unknown id, a deleted row, another prodi’s row and the other kind', async () => {
    expect(await getSumberDanaQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [deleted] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'X', status: 'draft', deletedAt: new Date() }).returning({ id: danaTable.id });
    expect(await getSumberDanaQuery(deleted!.id)).toBeNull();

    const [other] = await db.insert(danaTable).values({ prodiId: otherProdiId, kind: 'sumber', labelCustom: 'Y', status: 'draft' }).returning({ id: danaTable.id });
    expect(await getSumberDanaQuery(other!.id)).toBeNull();

    const [penggunaan] = await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Z', status: 'draft' }).returning({ id: danaTable.id });
    expect(await getSumberDanaQuery(penggunaan!.id)).toBeNull();
  });
});
