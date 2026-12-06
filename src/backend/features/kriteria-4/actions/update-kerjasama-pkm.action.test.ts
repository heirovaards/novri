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

const { updateKerjasamaPkmAction } = await import('./update-kerjasama-pkm.action');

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
    .values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM Awal', mitraId, ownerDosenId, status: 'draft', ...values })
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

  await createTestUserRow({ id: 'kaprodi-kerjasama-pkm-u', email: 'kaprodi-kerjasama-pkm-u@test.local', name: 'Kaprodi Kerjasama PkM U' });
  await createTestUserRow({ id: 'dtpr-kerjasama-pkm-u', email: 'dtpr-kerjasama-pkm-u@test.local', name: 'DTPR Kerjasama PkM U' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kerjasama-pkm-u' });

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Mitra PkM Baru U', negara: 'Indonesia' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019080', nama: 'Dr. Own PkM U' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019081', nama: 'Dr. Other PkM U' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-kerjasama-pkm-u', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateKerjasamaPkmAction', () => {
  it('updates Judul and re-points Mitra', async () => {
    const id = await insertKerjasama(null);
    const [newMitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Mitra PkM Diubah U', negara: 'Indonesia' }).returning({ id: mitraTable.id });

    const result = await updateKerjasamaPkmAction({ intent: 'draft', id, rowVersion: 1, judul: 'Kerjasama PkM Diubah', mitraId: newMitra!.id });

    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row).toMatchObject({ judul: 'Kerjasama PkM Diubah', mitraId: newMitra!.id });
  });

  it('lets a Kaprodi reassign Penanggung Jawab, including clearing it back to Prodi-owned', async () => {
    const id = await insertKerjasama(ownDosenId);

    const reassigned = await updateKerjasamaPkmAction({ intent: 'draft', id, rowVersion: 1, judul: 'Kerjasama PkM Awal', mitraId, dosenId: otherDosenId });
    expect(reassigned).toMatchObject({ ok: true });
    let [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row?.ownerDosenId).toBe(otherDosenId);

    const cleared = await updateKerjasamaPkmAction({ intent: 'draft', id, rowVersion: 2, judul: 'Kerjasama PkM Awal', mitraId });
    expect(cleared).toMatchObject({ ok: true });
    [row] = await db.select().from(kerjasamaTable).where(eq(kerjasamaTable.id, id));
    expect(row?.ownerDosenId).toBeNull();
  });

  it('lets a DTPR update their own row but refuses another’s', async () => {
    const ownId = await insertKerjasama(ownDosenId);
    const otherId = await insertKerjasama(otherDosenId);
    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-pkm-u', ['dtpr'], ownDosenId));

    expect(await updateKerjasamaPkmAction({ intent: 'draft', id: ownId, rowVersion: 1, judul: 'Kerjasama PkM Milikku', mitraId, dosenId: ownDosenId })).toMatchObject({ ok: true });
    expect(await updateKerjasamaPkmAction({ intent: 'draft', id: otherId, rowVersion: 1, judul: 'Kerjasama PkM Orang Lain', mitraId, dosenId: otherDosenId })).toMatchObject({
      ok: false,
      code: 'FORBIDDEN',
    });
  });

  it('refuses an update missing id or rowVersion', async () => {
    const id = await insertKerjasama(null);

    expect(await updateKerjasamaPkmAction({ intent: 'draft', judul: 'Tanpa id', mitraId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateKerjasamaPkmAction({ intent: 'draft', id, judul: 'Tanpa versi', mitraId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale rowVersion', async () => {
    const id = await insertKerjasama(null);

    expect(await updateKerjasamaPkmAction({ intent: 'draft', id, rowVersion: 5, judul: 'Kerjasama PkM Awal', mitraId })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });
});
