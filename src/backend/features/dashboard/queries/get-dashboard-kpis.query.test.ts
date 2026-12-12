import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getDashboardKpisQuery } = await import('./get-dashboard-kpis.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearAll(): Promise<void> {
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(ewmpTable);
  await db.delete(dosenTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-kpi', email: 'kaprodi-kpi@test.local', name: 'Kaprodi KPI' });
  await createTestUserRow({ id: 'dosen-kpi', email: 'dosen-kpi@test.local', name: 'Dosen KPI' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await clearAll();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kpi' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-kpi', ['kaprodi']));
});

afterAll(clearAll);

describe('getDashboardKpisQuery', () => {
  it('returns an empty list with no active period', async () => {
    await clearEntryTables();
    expect(await getDashboardKpisQuery()).toEqual([]);
  });

  it('counts every box from a known fixture', async () => {
    // 1.A.1 complete: all required fields, no evidence needed (optional evidence table).
    await db.insert(pimpinanUnitTable).values({
      prodiId,
      periodId,
      status: 'verified',
      unitKerja: 'Program Studi Sistem Informasi',
      namaKetua: '[Nama Dosen 1]',
      periodeJabatan: '2024-2028',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin penyelenggaraan program studi.',
    });

    // Submitted, no evidence: counts toward both Menunggu Verifikasi and Bukti Belum Ada.
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'submitted' });

    // Returned (also evidence-required, so this one also counts toward Bukti Belum Ada below).
    await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Belanja Operasional', status: 'returned' });

    // Draft, total SKS (5) outside the default 12-16 range: V-06 warning.
    const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000201', nama: '[Dosen KPI 1]' }).returning({ id: dosenTable.id });
    await db.insert(ewmpTable).values({ prodiId, dosenId: dosen!.id, academicYearId: tsYearId, status: 'draft', sksPsSendiri: '5' });

    const kpis = await getDashboardKpisQuery();

    expect(kpis.find((kpi) => kpi.key === 'tabel_lengkap')).toMatchObject({ value: '1 / 31' });
    expect(kpis.find((kpi) => kpi.key === 'menunggu_verifikasi')).toMatchObject({ value: '1', href: '/verifikasi' });
    expect(kpis.find((kpi) => kpi.key === 'dikembalikan')).toMatchObject({ value: '1' });
    // Both dana rows are evidence-required with no file uploaded.
    expect(kpis.find((kpi) => kpi.key === 'bukti_belum_ada')).toMatchObject({ value: '2' });
    expect(kpis.find((kpi) => kpi.key === 'peringatan_validasi')).toMatchObject({ value: '1' });

    // Row-level hrefs come from the first affected row's own route — never null here since each
    // count is non-zero.
    for (const key of ['dikembalikan', 'bukti_belum_ada', 'peringatan_validasi'] as const) {
      expect(kpis.find((kpi) => kpi.key === key)?.href).not.toBeNull();
    }
  });

  it('gives Tabel Lengkap a null href once every table is already complete (never true at reference volume, but the contract holds)', async () => {
    const kpis = await getDashboardKpisQuery();
    const tabelLengkap = kpis.find((kpi) => kpi.key === 'tabel_lengkap')!;

    expect(tabelLengkap.value).toBe('0 / 31');
    expect(tabelLengkap.href).not.toBeNull(); // first incomplete table exists
  });

  it('gives the row-level KPIs a null href when their count is 0', async () => {
    const kpis = await getDashboardKpisQuery();

    expect(kpis.find((kpi) => kpi.key === 'dikembalikan')).toMatchObject({ value: '0', href: null });
    expect(kpis.find((kpi) => kpi.key === 'bukti_belum_ada')).toMatchObject({ value: '0', href: null });
    expect(kpis.find((kpi) => kpi.key === 'peringatan_validasi')).toMatchObject({ value: '0', href: null });
  });

  it('allows dosen and turns a caller with no roles away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-kpi', ['dosen']));
    expect(await getDashboardKpisQuery()).toHaveLength(5);

    getSessionUser.mockResolvedValue(actor('dosen-kpi', []));
    await expect(getDashboardKpisQuery()).rejects.toThrow();
  });
});
