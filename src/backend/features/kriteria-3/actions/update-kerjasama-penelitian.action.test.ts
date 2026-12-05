import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateKerjasamaPenelitianAction } = await import('./update-kerjasama-penelitian.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let mitraId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertKerjasama(ownerDosenId: string | null, values: Partial<typeof kerjasamaTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(kerjasamaTable)
    .values({ prodiId, kind: 'penelitian', judul: 'Kerjasama Awal', mitraId, ownerDosenId, status: 'draft', ...values })
    .returning({ id: kerjasamaTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(kerjasamaDanaTable);
  await db.delete(kerjasamaTable);
  await clearEntryTables();
  await db.delete(dosenTable);
  await db.delete(mitraTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-kerjasama-ukp', email: 'kaprodi-kerjasama-ukp@test.local', name: 'Kaprodi Kerjasama UKP' });
  await createTestUserRow({ id: 'dtpr-kerjasama-ukp', email: 'dtpr-kerjasama-ukp@test.local', name: 'DTPR Kerjasama UKP' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kerjasama-ukp' });

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Universitas Mitra UKP', negara: 'Indonesia' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019050', nama: 'Dr. Own UKP' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019051', nama: 'Dr. Other UKP' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-kerjasama-ukp', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateKerjasamaPenelitianAction', () => {
  it('updates Judul and re-points Mitra', async () => {
    const id = await insertKerjasama(null);
    const [newMitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Mitra Baru UKP', negara: 'Indonesia' }).returning({ id: mitraTable.id });

    const result = await updateKerjasamaPenelitianAction({ intent: 'draft', id, rowVersion: 1, judul: 'Kerjasama Diubah', mitraId: newMitra!.id });

    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row).toMatchObject({ judul: 'Kerjasama Diubah', mitraId: newMitra!.id });
  });

  it('lets a Kaprodi reassign Penanggung Jawab, including clearing it back to Prodi-owned', async () => {
    const id = await insertKerjasama(ownDosenId);

    const reassigned = await updateKerjasamaPenelitianAction({ intent: 'draft', id, rowVersion: 1, judul: 'Kerjasama Awal', mitraId, dosenId: otherDosenId });
    expect(reassigned).toMatchObject({ ok: true });
    let [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row?.ownerDosenId).toBe(otherDosenId);

    const cleared = await updateKerjasamaPenelitianAction({ intent: 'draft', id, rowVersion: 2, judul: 'Kerjasama Awal', mitraId });
    expect(cleared).toMatchObject({ ok: true });
    [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row?.ownerDosenId).toBeNull();
  });

  it('lets a DTPR update their own row but refuses another’s', async () => {
    const ownId = await insertKerjasama(ownDosenId);
    const otherId = await insertKerjasama(otherDosenId);
    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-ukp', ['dtpr'], ownDosenId));

    expect(await updateKerjasamaPenelitianAction({ intent: 'draft', id: ownId, rowVersion: 1, judul: 'Kerjasama Milikku', mitraId, dosenId: ownDosenId })).toMatchObject({ ok: true });
    // `assertEntryAccess` checks the owner being *claimed*, same as on a create — it has no
    // notion of "the existing owner" to compare against on an update. Still refused here because
    // the DTPR correctly keeps the other dosen's row pointed at them, not at themselves; a DTPR
    // re-pointing someone else's row to their own `dosenId` is a pre-existing gap in that shared
    // check, out of this task's scope, flagged to the leader separately.
    expect(await updateKerjasamaPenelitianAction({ intent: 'draft', id: otherId, rowVersion: 1, judul: 'Kerjasama Orang Lain', mitraId, dosenId: otherDosenId })).toMatchObject({
      ok: false,
      code: 'FORBIDDEN',
    });
  });

  it('refuses an update missing id or rowVersion', async () => {
    const id = await insertKerjasama(null);

    expect(await updateKerjasamaPenelitianAction({ intent: 'draft', judul: 'Tanpa id', mitraId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateKerjasamaPenelitianAction({ intent: 'draft', id, judul: 'Tanpa versi', mitraId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale rowVersion', async () => {
    const id = await insertKerjasama(null);

    expect(await updateKerjasamaPenelitianAction({ intent: 'draft', id, rowVersion: 5, judul: 'Kerjasama Awal', mitraId })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });
});
