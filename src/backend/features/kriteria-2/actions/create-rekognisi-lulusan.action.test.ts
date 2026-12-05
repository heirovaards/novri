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
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createRekognisiLulusanAction } = await import('./create-rekognisi-lulusan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;
let sumberId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-rek-csa' })
    .returning({ id: fileTable.id });
  return file!.id;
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
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;
  ts2YearId = ts2!.id;

  const [sumber] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_rekognisi')).limit(1);
  sumberId = sumber!.id;

  await createTestUserRow({ id: 'kaprodi-rek-csa', email: 'kaprodi-rek-csa@test.local', name: 'Kaprodi Rekognisi CSA' });
  await createTestUserRow({ id: 'adminprodi-rek-csa', email: 'adminprodi-rek-csa@test.local', name: 'Admin Prodi Rekognisi CSA' });
  await createTestUserRow({ id: 'dtpr-rek-csa', email: 'dtpr-rek-csa@test.local', name: 'DTPR Rekognisi CSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-rek-csa' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-rek-csa', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createRekognisiLulusanAction', () => {
  it('creates a draft identified by a reference option and a Jenis Pengakuan', async () => {
    const result = await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara Kompetisi Nasional' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(rekognisiTable);
    expect(row).toMatchObject({ prodiId, sumberId, sumberCustom: null, jenisPengakuan: 'Juara Kompetisi Nasional' });
  });

  it('creates a draft identified by a custom "Lainnya" label', async () => {
    const result = await createRekognisiLulusanAction({ intent: 'draft', sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Penghargaan Komunitas' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(rekognisiTable);
    expect(row).toMatchObject({ sumberId: null, sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Penghargaan Komunitas' });
  });

  it('submits via "Lainnya" alone — sumberId is not in requiredOnSubmit, so V-01 never flags it missing (entity-registry.ts)', async () => {
    const fileId = await uploadFile('bukti-custom-submit.pdf');

    const result = await createRekognisiLulusanAction({
      intent: 'submit',
      sumberCustom: 'Komunitas Alumni',
      jenisPengakuan: 'Penghargaan Komunitas',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 1 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('submits once the three years and Link Bukti are present, writing the rekognisi_tahun rows', async () => {
    const fileId = await uploadFile('bukti-rekognisi.pdf');

    const result = await createRekognisiLulusanAction({
      intent: 'submit',
      sumberId,
      jenisPengakuan: 'Juara Kompetisi Nasional',
      years: { [ts2YearId]: 2, [ts1YearId]: 0, [tsYearId]: 3 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    if (!result.ok) return;
    const years = await db.select().from(rekognisiTahunTable).where(eq(rekognisiTahunTable.rekognisiId, result.data.id));
    expect(years).toHaveLength(3);
    expect(years.find((year) => year.academicYearId === tsYearId)?.jumlah).toBe(3);
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-rek-csa', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createRekognisiLulusanAction({
      intent: 'submit',
      sumberId,
      jenisPengakuan: 'Juara Kompetisi Nasional',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createRekognisiLulusanAction({
      intent: 'submit',
      sumberId,
      jenisPengakuan: 'Juara Kompetisi Nasional',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti', message: 'Link Bukti wajib diunggah sebelum diajukan.' });
  });

  it('refuses "Ajukan" with a year left blank, at the schema', async () => {
    const result = await createRekognisiLulusanAction({
      intent: 'submit',
      sumberId,
      jenisPengakuan: 'Juara Kompetisi Nasional',
      years: { [ts2YearId]: null, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a blank Jenis Pengakuan Lulusan, at the schema, even as a draft', async () => {
    const result = await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: '' });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('allows two rows with the same Sumber and the same Jenis Pengakuan — no uniqueness (PRD §8.20)', async () => {
    const first = await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara Kompetisi Nasional' });
    const second = await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara Kompetisi Nasional' });

    expect(first).toMatchObject({ ok: true });
    expect(second).toMatchObject({ ok: true });
    const rows = await db.select().from(rekognisiTable);
    expect(rows).toHaveLength(2);
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-rek-csa', ['dtpr']));
    expect(await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createRekognisiLulusanAction({ intent: 'draft', sumberId, jenisPengakuan: 'Juara' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
