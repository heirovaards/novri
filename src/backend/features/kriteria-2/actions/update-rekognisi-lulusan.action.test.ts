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
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateRekognisiLulusanAction } = await import('./update-rekognisi-lulusan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let rekognisiId: string;
let sumberId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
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

  await createTestUserRow({ id: 'adminprodi-rek-usa', email: 'adminprodi-rek-usa@test.local', name: 'Admin Prodi Rekognisi USA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-rek-usa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-rek-usa', ['admin_prodi']));

  const [row] = await db.insert(rekognisiTable).values({ prodiId, sumberId, jenisPengakuan: 'Juara Kompetisi Nasional', status: 'draft' }).returning({ id: rekognisiTable.id });
  rekognisiId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updateRekognisiLulusanAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateRekognisiLulusanAction({ intent: 'draft', id: rekognisiId, sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('changes the Sumber to a custom label and the Jenis Pengakuan on an existing row', async () => {
    const result = await updateRekognisiLulusanAction({ intent: 'draft', id: rekognisiId, rowVersion: 1, sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Penghargaan Komunitas' });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(rekognisiTable).where(eq(rekognisiTable.id, rekognisiId));
    expect(row).toMatchObject({ sumberId: null, sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Penghargaan Komunitas' });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateRekognisiLulusanAction({ intent: 'draft', id: rekognisiId, rowVersion: 99, sumberId, jenisPengakuan: 'Juara' });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses an id from another prodi as not found', async () => {
    const result = await updateRekognisiLulusanAction({ intent: 'draft', id: '11111111-1111-4111-8111-111111111111', rowVersion: 1, sumberId, jenisPengakuan: 'Juara' });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateRekognisiLulusanAction({ intent: 'draft', id: rekognisiId, rowVersion: 1, sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
