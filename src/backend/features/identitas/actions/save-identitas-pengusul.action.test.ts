import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveIdentitasPengusulAction } = await import('./save-identitas-pengusul.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let peringkatId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.1 marks required, so V-01 passes and only the attachments can block. */
function completeIdentitas(): Record<string, unknown> {
  return {
    perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
    upps: 'Fakultas Biosains, Teknologi, dan Inovasi',
    jenisProgram: 'Sarjana',
    namaPs: 'Sistem Informasi',
    alamat: '[Alamat PS]',
    telepon: '[Nomor Telepon]',
    email: 'si@lkps.local',
    website: 'https://lkps.local',
    skPtNomor: '[Nomor SK Pendirian PT]',
    skPtTanggal: '1960-06-01',
    skPtPejabat: '[Pejabat Penandatangan]',
    skPsNomor: '[Nomor SK Pembukaan PS]',
    skPsTanggal: '2019-07-01',
    skPsPejabat: '[Pejabat Penandatangan]',
    tahunPertama: 2019,
    peringkatId,
    skAkreditasiNomor: '[Nomor SK BAN-PT]',
  };
}

const skKinds: PeriodAttachmentKind[] = ['sk_pendirian', 'sk_pembukaan', 'sk_akreditasi'];

async function attachSk(kind: PeriodAttachmentKind): Promise<void> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `idp/${kind}.pdf`, originalName: `${kind}.pdf`, mime: 'application/pdf', sizeBytes: 2048, sha256: `sha-idp-${kind}`, uploadedBy: 'adminprodi-idp-save' })
    .returning({ id: fileTable.id });
  await db.insert(periodAttachmentTable).values({ periodId, kind, fileId: file!.id, createdBy: 'adminprodi-idp-save' });
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(identitasPengusulTable);
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [peringkat] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi')).limit(1);
  peringkatId = peringkat!.id;
  await createTestUserRow({ id: 'kaprodi-idp-save', email: 'kaprodi-idp-save@test.local', name: 'Kaprodi IDP Save' });
  await createTestUserRow({ id: 'adminprodi-idp-save', email: 'adminprodi-idp-save@test.local', name: 'Admin Prodi IDP Save' });
  await createTestUserRow({ id: 'dtpr-idp-save', email: 'dtpr-idp-save@test.local', name: 'DTPR IDP Save' });
  await createTestUserRow({ id: 'dosen-idp-save', email: 'dosen-idp-save@test.local', name: 'Dosen IDP Save' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-save' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-idp-save', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveIdentitasPengusulAction', () => {
  it('saves a draft with only the instrument’s ID field filled', async () => {
    const result = await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(identitasPengusulTable);
    expect(row).toMatchObject({ periodId, prodiId, perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya', upps: null, tahunPertama: null });
  });

  it('refuses a submit while any of the three SK attachments is missing, and writes nothing', async () => {
    await attachSk('sk_pendirian');
    await attachSk('sk_pembukaan');

    const result = await saveIdentitasPengusulAction({ intent: 'submit', ...completeIdentitas() });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toEqual([
      { ruleId: 'V-02', severity: 'error', field: 'sk_akreditasi', message: 'SK Akreditasi wajib diunggah sebelum diajukan.' },
    ]);
    expect(await db.select().from(identitasPengusulTable)).toHaveLength(0);
  });

  it('reports one violation per missing attachment', async () => {
    const result = await saveIdentitasPengusulAction({ intent: 'submit', ...completeIdentitas() });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.violations?.map((violation) => violation.field)).toEqual(skKinds);
  });

  it('accepts a submit once all three SK attachments are there', async () => {
    for (const kind of skKinds) await attachSk(kind);

    const result = await saveIdentitasPengusulAction({ intent: 'submit', ...completeIdentitas() });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(identitasPengusulTable);
    expect(row).toMatchObject({ status: 'submitted', submittedBy: 'adminprodi-idp-save', selfVerified: false });
  });

  it('lands a Kaprodi submit on verified with self_verified (D-12)', async () => {
    for (const kind of skKinds) await attachSk(kind);
    getSessionUser.mockResolvedValue(actor('kaprodi-idp-save', ['kaprodi']));

    const result = await saveIdentitasPengusulAction({ intent: 'submit', ...completeIdentitas() });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
    const [row] = await db.select().from(identitasPengusulTable);
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-idp-save' });
  });

  it('updates the period’s row in place when given its id and version', async () => {
    const created = await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'Nama Lama' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await saveIdentitasPengusulAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, perguruanTinggi: 'Nama Baru', upps: 'FBTI' });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const rows = await db.select().from(identitasPengusulTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ perguruanTinggi: 'Nama Baru', upps: 'FBTI' });
  });

  it('answers CONFLICT rather than inserting a second row for the period', async () => {
    await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'Pertama' });

    const second = await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'Kedua' });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(identitasPengusulTable)).toHaveLength(1);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'Pertama' });
    if (!created.ok) throw new Error('fixture failed');

    expect(await saveIdentitasPengusulAction({ intent: 'draft', id: created.data.id, rowVersion: 7, perguruanTinggi: 'Lain' })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a submit whose required fields are missing, before any rule runs', async () => {
    const result = await saveIdentitasPengusulAction({ intent: 'submit', perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya' });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.namaPs).toBe('Wajib diisi.');
  });

  it('allows a DTPR and a Dosen, and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-idp-save', ['dtpr']));
    const created = await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'X' });
    expect(created).toMatchObject({ ok: true });

    // The second write needs the row version the first one produced: this table is a single
    // upsert-by-key row, so a stale version is a CONFLICT, not an authorisation failure.
    getSessionUser.mockResolvedValue(actor('dosen-idp-save', ['dosen']));
    expect(
      await saveIdentitasPengusulAction({
        intent: 'draft',
        perguruanTinggi: 'X',
        id: created.ok ? created.data.id : undefined,
        rowVersion: created.ok ? created.data.rowVersion : undefined,
      }),
    ).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'X' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveIdentitasPengusulAction({ intent: 'draft', perguruanTinggi: 'X' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
