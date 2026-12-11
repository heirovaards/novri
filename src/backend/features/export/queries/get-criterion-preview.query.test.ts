import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { runSeed } from '../../../db/seed/run-seed';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';
import { buildPeriodSnapshot } from '../../period/lib/build-period-snapshot';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getCriterionPreviewQuery } = await import('./get-criterion-preview.query');
const { getIdentitasPreviewQuery } = await import('./get-identitas-preview.query');
const { getExportOverviewQuery } = await import('./get-export-overview.query');

const db = getTestDb();
const USER_ID = 'kaprodi-snap-preview';
let prodiId: string;
let storageRoot: string;
let previousStoragePath: string | undefined;
let originalPeringkatId: string | null = null;
let originalPeringkatLabel: string | null = null;

function actor(): SessionUser {
  return {
    id: USER_ID,
    name: 'Kaprodi Snapshot Preview',
    email: `${USER_ID}@test.local`,
    roles: ['kaprodi'],
    prodiId,
    dosenId: null,
    mustChangePassword: false,
  };
}

beforeAll(async () => {
  previousStoragePath = process.env.STORAGE_LOCAL_PATH;
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-snap-preview-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;

  await runSeed(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Kaprodi Snapshot Preview' });
  getSessionUser.mockResolvedValue(actor());
});

afterAll(async () => {
  if (originalPeringkatId && originalPeringkatLabel) {
    await db.update(refOptionTable).set({ label: originalPeringkatLabel }).where(eq(refOptionTable.id, originalPeringkatId));
  }
  await db.delete(periodSnapshotTable);
  await db.delete(periodAttachmentTable);
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
  await db.delete(cpmkMkTable);
  await db.delete(cplPlTable);
  await db.delete(mkPlTable);
  await db.delete(mkDosenTable);
  await db.delete(cpmkTable);
  await db.delete(cplTable);
  await db.delete(profilLulusanTable);
  await db.delete(dosenYearTable);
  await db.delete(userDosenTable);
  await db.delete(mahasiswaTable);
  await db.delete(mitraTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);
  if (previousStoragePath === undefined) {
    delete process.env.STORAGE_LOCAL_PATH;
  } else {
    process.env.STORAGE_LOCAL_PATH = previousStoragePath;
  }
  await rm(storageRoot, { recursive: true, force: true });
});

describe('Snapshot-aware previews and export overview', () => {
  it('reads criterion preview, identitas preview, and export overview from the latest snapshot when locked, unaffected by post-lock master edits, and falls back to live when no snapshot exists', async () => {
    const openPeriod = (await getActivePeriodQuery())!;
    expect(openPeriod.status).toBe('open');

    const [verifiedPenelitian] = await db
      .select({ ownerDosenId: tridharmaTable.ownerDosenId })
      .from(tridharmaTable)
      .where(and(eq(tridharmaTable.kind, 'penelitian'), eq(tridharmaTable.status, 'verified')))
      .limit(1);
    expect(verifiedPenelitian).toBeDefined();
    expect(verifiedPenelitian!.ownerDosenId).not.toBeNull();

    const [ketuaDosen] = await db
      .select({ id: dosenTable.id, nama: dosenTable.nama })
      .from(dosenTable)
      .where(eq(dosenTable.id, verifiedPenelitian!.ownerDosenId!))
      .limit(1);
    const originalDosenNama = ketuaDosen!.nama;

    const [identitasRow] = await db
      .select({ id: identitasPengusulTable.id, peringkatId: identitasPengusulTable.peringkatId })
      .from(identitasPengusulTable)
      .where(eq(identitasPengusulTable.periodId, openPeriod.id))
      .limit(1);
    if (identitasRow) {
      // Ensure Identitas Pengusul is verified so export-mode snapshot compilation includes its values.
      await db
        .update(identitasPengusulTable)
        .set({ status: 'verified' })
        .where(eq(identitasPengusulTable.id, identitasRow.id));
    }
    if (identitasRow?.peringkatId) {
      const [opt] = await db
        .select({ id: refOptionTable.id, label: refOptionTable.label })
        .from(refOptionTable)
        .where(eq(refOptionTable.id, identitasRow.peringkatId))
        .limit(1);
      if (opt) {
        originalPeringkatId = opt.id;
        originalPeringkatLabel = opt.label;
      }
    }

    // Build snapshot seq 1 and lock period.
    const snap1 = await buildPeriodSnapshot(db, {
      prodiId,
      period: openPeriod,
      actor: { id: USER_ID, name: 'Kaprodi Snapshot Preview' },
    });

    await db
      .update(lkpsPeriodTable)
      .set({ status: 'locked', lockedBy: USER_ID, lockedAt: new Date() })
      .where(eq(lkpsPeriodTable.id, openPeriod.id));

    // Edit master data AFTER lock.
    const mutatedDosenNama = '[DOSEN PREVIEW DIUBAH]';
    const mutatedPeringkat = 'PERINGKAT PREVIEW DIUBAH';
    await db.update(dosenTable).set({ nama: mutatedDosenNama }).where(eq(dosenTable.id, ketuaDosen!.id));
    if (originalPeringkatId) {
      await db.update(refOptionTable).set({ label: mutatedPeringkat }).where(eq(refOptionTable.id, originalPeringkatId));
    }

    // 1. Criterion preview reads frozen snapshot data (no mutated dosen name) and resolves exportHrefs.
    const c3Preview = await getCriterionPreviewQuery(3);
    expect(c3Preview).not.toBeNull();
    const table3a2 = c3Preview!.tables.find((t) => t.code === '3.A.2');
    expect(table3a2).toBeDefined();
    expect(JSON.stringify(table3a2)).toContain(originalDosenNama);
    expect(JSON.stringify(table3a2)).not.toContain(mutatedDosenNama);
    expect(c3Preview!.exportHrefs['3.A.2']).toBe('/api/export/tabel/3a2');

    // 2. Identitas preview reads frozen snapshot sheets and statuses (no mutated peringkat label).
    const identitasPreview = await getIdentitasPreviewQuery();
    expect(identitasPreview).toHaveLength(3);
    expect(identitasPreview.map((t) => t.code)).toEqual(['Identitas', 'Daftar PS', 'Tim Penyusun']);
    if (originalPeringkatLabel) {
      expect(JSON.stringify(identitasPreview[0])).toContain(originalPeringkatLabel);
      expect(JSON.stringify(identitasPreview[0])).not.toContain(mutatedPeringkat);
    }
    expect(identitasPreview[0]!.status).toBe(snap1.payload.identitasStatus.parts.find((p) => p.key === 'pengusul')!.status);

    // 3. Export overview reads frozen counts, criteria statuses, and identitas status from snapshot.
    const overview = await getExportOverviewQuery();
    expect(overview).not.toBeNull();
    expect(overview!.period.status).toBe('locked');
    expect(overview!.totalTables).toBe(31);
    expect(overview!.completeTables).toBe(snap1.payload.summary.completeTables);
    expect(overview!.incompleteTables).toBe(31 - snap1.payload.summary.completeTables);
    expect(overview!.unverifiedEntries).toBe(snap1.payload.summary.unverifiedEntries);
    expect(overview!.missingEvidenceEntries).toBe(snap1.payload.summary.missingEvidenceEntries);
    expect(overview!.identitas.overall).toBe(snap1.payload.identitasStatus.overall);
    expect(overview!.criteria).toHaveLength(6);

    // 4. Fallback when locked period has NO snapshot: all three queries fall back cleanly to live data.
    await db.delete(periodSnapshotTable).where(eq(periodSnapshotTable.periodId, openPeriod.id));

    const fallbackC3 = await getCriterionPreviewQuery(3);
    expect(fallbackC3).not.toBeNull();
    expect(JSON.stringify(fallbackC3!.tables.find((t) => t.code === '3.A.2'))).toContain(mutatedDosenNama);

    const fallbackIdentitas = await getIdentitasPreviewQuery();
    expect(fallbackIdentitas).toHaveLength(3);
    if (originalPeringkatId) {
      expect(JSON.stringify(fallbackIdentitas[0])).toContain(mutatedPeringkat);
    }

    const fallbackOverview = await getExportOverviewQuery();
    expect(fallbackOverview).not.toBeNull();
    expect(fallbackOverview!.totalTables).toBe(31);
  });
});
