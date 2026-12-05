import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getRekognisiLulusanQuery } = await import('./get-rekognisi-lulusan.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let otherProdiId: string;
let sumberId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(rekognisiTahunTable);
  await db.delete(rekognisiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  const [sumber] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_rekognisi')).limit(1);
  sumberId = sumber!.id;

  await createTestUserRow({ id: 'kaprodi-rek-gsa', email: 'kaprodi-rek-gsa@test.local', name: 'Kaprodi Rekognisi GSA' });

  const [fakultas] = await db.select({ id: fakultasTable.id }).from(fakultasTable).limit(1);
  const [otherProdi] = await db
    .insert(prodiTable)
    .values({ nama: 'Prodi Lain GSA', kode: 'LAIN-GSA-REK', fakultasId: fakultas!.id, jenjang: 'S1' })
    .returning({ id: prodiTable.id });
  otherProdiId = otherProdi!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-rek-gsa' });

  getSessionUser.mockResolvedValue(actor('kaprodi-rek-gsa', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(prodiTable).where(eq(prodiTable.id, otherProdiId));
});

describe('getRekognisiLulusanQuery', () => {
  it('returns the row with its years and evidence files', async () => {
    const [row] = await db.insert(rekognisiTable).values({ prodiId, sumberId, jenisPengakuan: 'Juara Kompetisi Nasional', status: 'draft' }).returning({ id: rekognisiTable.id });
    await db.insert(rekognisiTahunTable).values({ rekognisiId: row!.id, academicYearId: tsYearId, jumlah: 4 });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'y', uploadedBy: 'kaprodi-rek-gsa' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'rekognisi', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-rek-gsa' });

    const detail = await getRekognisiLulusanQuery(row!.id);

    expect(detail).toMatchObject({
      id: row!.id,
      sumberId,
      sumberCustom: null,
      jenisPengakuan: 'Juara Kompetisi Nasional',
      years: { [tsYearId]: 4 },
      status: 'draft',
      rowVersion: 1,
    });
    expect(detail?.buktiFiles).toEqual([{ id: file!.id, name: 'bukti.pdf', size: 10, mime: 'application/pdf' }]);
  });

  it('returns null for an unknown id, a deleted row and another prodi’s row', async () => {
    expect(await getRekognisiLulusanQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [deleted] = await db.insert(rekognisiTable).values({ prodiId, sumberId, jenisPengakuan: 'Juara', status: 'draft', deletedAt: new Date() }).returning({ id: rekognisiTable.id });
    expect(await getRekognisiLulusanQuery(deleted!.id)).toBeNull();

    const [other] = await db.insert(rekognisiTable).values({ prodiId: otherProdiId, sumberId, jenisPengakuan: 'Juara', status: 'draft' }).returning({ id: rekognisiTable.id });
    expect(await getRekognisiLulusanQuery(other!.id)).toBeNull();
  });
});
