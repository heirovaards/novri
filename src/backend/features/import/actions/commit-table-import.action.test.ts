import { and, desc, eq } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tableImportCatalog } from '@shared/constants/table-import-catalog';
import type { ImportPreview } from '@shared/types/import-preview.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { importJobTable } from '../../../db/tables/import-job.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { commitTableImportAction } = await import('./commit-table-import.action');
const { previewTableImportHandler } = await import('../handlers/preview-table-import.handler');
const { downloadTableTemplateHandler } = await import('../handlers/download-table-template.handler');
const { downloadAllTemplatesZipHandler } = await import('../handlers/download-all-templates-zip.handler');
const { downloadImportErrorReportHandler } = await import('../handlers/download-import-error-report.handler');

const db = getTestDb();

function makeActor(id: string, prodiId: string, roles: SessionUser['roles'] = ['admin_prodi']): SessionUser {
  return { id, name: 'Test Operator', email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function makeWorkbookBuffer(headers: string[], rows: (string | number)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Data');
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function makePreviewRequest(key: string, buffer: Buffer): Request {
  const baseUrl = process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000';
  const origin = new URL(baseUrl).origin;
  const formData = new FormData();
  formData.append('file', new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'import.xlsx');
  return new Request(`${origin}/api/import/tabel/${key}/preview`, {
    method: 'POST',
    headers: { origin },
    body: formData,
  });
}

function listZipEntries(zipBuffer: Buffer): string[] {
  const entries: string[] = [];
  // Scan ZIP Central Directory file headers (signature 0x02014b50 = "PK\x01\x02")
  for (let offset = 0; offset <= zipBuffer.length - 46; offset++) {
    if (zipBuffer.readUInt32LE(offset) === 0x02014b50) {
      const nameLength = zipBuffer.readUInt16LE(offset + 28);
      const extraLength = zipBuffer.readUInt16LE(offset + 30);
      const commentLength = zipBuffer.readUInt16LE(offset + 32);
      const nameStart = offset + 46;
      const nameEnd = nameStart + nameLength;
      if (nameEnd <= zipBuffer.length) {
        entries.push(zipBuffer.subarray(nameStart, nameEnd).toString('utf8'));
        offset = nameEnd + extraLength + commentLength - 1;
      }
    }
  }
  return entries;
}

describe('generic table import engine (templates, preview, commit, period lock, audit)', () => {
  let prodiId: string;
  let tsYearId: string;
  let ts2YearId: string;
  let actorId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);
    await seedReferenceLists(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;

    // Pick a year with at least 3 earlier academic years so assertPeriodOpen resolves TS-3..TS.
    const years = await db.select().from(academicYearTable).orderBy(academicYearTable.startYear);
    const ts = years.at(-1)!;
    const ts2 = years.at(-3)!;
    tsYearId = ts.id;
    ts2YearId = ts2.id;

    actorId = await createTestUserRow();
  });

  async function cleanupFixtures(): Promise<void> {
    await clearEntryTables();
    await db.delete(mkPlTable);
    await db.delete(mataKuliahTable).where(eq(mataKuliahTable.prodiId, prodiId));
    await db.delete(profilLulusanTable).where(eq(profilLulusanTable.prodiId, prodiId));
    await db.delete(mitraTable).where(eq(mitraTable.prodiId, prodiId));
    await db.delete(importJobTable).where(eq(importJobTable.prodiId, prodiId));
  }

  beforeEach(async () => {
    await cleanupFixtures();
    getSessionUser.mockResolvedValue(makeActor(actorId, prodiId));
  });

  afterAll(async () => {
    await cleanupFixtures();
  });

  async function createPeriod(status: 'open' | 'locked' = 'open'): Promise<string> {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status, createdBy: actorId })
      .returning({ id: lkpsPeriodTable.id });
    return period!.id;
  }

  it('downloads per-table template and all-templates ZIP archive', async () => {
    await createPeriod('open');

    const tplResponse = await downloadTableTemplateHandler(new Request('http://localhost:3000/api/import/tabel/1a2/template'), {
      params: Promise.resolve({ key: '1a2' }),
    });
    expect(tplResponse.status).toBe(200);
    expect(tplResponse.headers.get('content-disposition')).toContain('1.A.2');
    const tplBytes = Buffer.from(await tplResponse.arrayBuffer());
    expect(tplBytes.subarray(0, 2).toString('utf8')).toBe('PK');

    const zipResponse = await downloadAllTemplatesZipHandler();
    expect(zipResponse.status).toBe(200);
    expect(zipResponse.headers.get('content-type')).toBe('application/zip');
    const zipBytes = Buffer.from(await zipResponse.arrayBuffer());
    expect(zipBytes.subarray(0, 2).toString('utf8')).toBe('PK');

    const zipEntries = listZipEntries(zipBytes);
    expect(zipEntries).toHaveLength(41);
    expect([...zipEntries].sort()).toEqual(tableImportCatalog.map((item) => `${item.zipFolder}/${item.filename}`).sort());
  });

  it('previews, produces error report, and atomically commits Master Data (mitra) with upsert and audit log', async () => {
    const buffer = await makeWorkbookBuffer(
      ['Nama Mitra', 'Jenis Mitra', 'Negara'],
      [
        ['PT Atma Digital', '', 'Indonesia'],
        ['', '', 'Indonesia'],
      ],
    );

    const previewRes = await previewTableImportHandler(makePreviewRequest('mitra', buffer), { params: Promise.resolve({ key: 'mitra' }) });
    expect(previewRes.status).toBe(200);
    const preview = (await previewRes.json()) as ImportPreview;
    expect(preview.totalRows).toBe(2);
    expect(preview.validCount).toBe(1);
    expect(preview.errorCount).toBe(1);

    const errRes = await downloadImportErrorReportHandler(new Request(`http://localhost:3000/api/import/${preview.jobId}/error-report`), {
      params: Promise.resolve({ jobId: preview.jobId }),
    });
    expect(errRes.status).toBe(200);

    const commitRes = await commitTableImportAction({ jobId: preview.jobId, updateExisting: false });
    expect(commitRes.ok).toBe(true);
    if (!commitRes.ok) throw new Error('expected ok');
    expect(commitRes.data).toEqual({ inserted: 1, updated: 0, skipped: 1 });

    const [mitra] = await db.select().from(mitraTable).where(eq(mitraTable.prodiId, prodiId));
    expect(mitra?.nama).toBe('PT Atma Digital');
    expect(mitra?.archivedAt).toBeNull();

    // Re-import same mitra with updateExisting: true
    const updateBuf = await makeWorkbookBuffer(['Nama Mitra', 'Jenis Mitra', 'Negara'], [['PT Atma Digital', '', 'Singapura']]);
    const previewRes2 = await previewTableImportHandler(makePreviewRequest('mitra', updateBuf), { params: Promise.resolve({ key: 'mitra' }) });
    const preview2 = (await previewRes2.json()) as ImportPreview;
    expect(preview2.duplicateCount).toBe(1);

    const commitRes2 = await commitTableImportAction({ jobId: preview2.jobId, updateExisting: true });
    expect(commitRes2.ok).toBe(true);
    if (!commitRes2.ok) throw new Error('expected ok');
    expect(commitRes2.data).toEqual({ inserted: 0, updated: 1, skipped: 0 });

    const [updatedMitra] = await db.select().from(mitraTable).where(eq(mitraTable.prodiId, prodiId));
    expect(updatedMitra?.negara).toBe('Singapura');

    const [audit] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.action, 'import'), eq(auditLogTable.entityType, 'mitra')))
      .orderBy(desc(auditLogTable.at))
      .limit(1);
    expect(audit?.meta).toMatchObject({ key: 'mitra', updated: 1 });
  });

  it('commits LKPS 1a2 as draft, populates dana_tahun, and clears Nihil flag', async () => {
    const periodId = await createPeriod('open');
    await db.insert(periodTableFlagTable).values({ periodId, tableCode: '1.A.2', isNihil: true, updatedBy: actorId });

    const buffer = await makeWorkbookBuffer(
      ['Sumber Pendanaan', 'Sumber Lainnya', 'TS-2 (Rp)', 'TS-1 (Rp)', 'TS (Rp)'],
      [['', 'Hibah Riset Internal', 100000000, 120000000, 150000000]],
    );

    const previewRes = await previewTableImportHandler(makePreviewRequest('1a2', buffer), { params: Promise.resolve({ key: '1a2' }) });
    expect(previewRes.status).toBe(200);
    const preview = (await previewRes.json()) as ImportPreview;
    expect(preview.validCount).toBe(1);

    const commitRes = await commitTableImportAction({ jobId: preview.jobId, updateExisting: false });
    expect(commitRes.ok).toBe(true);
    if (!commitRes.ok) throw new Error('expected ok');
    expect(commitRes.data).toEqual({ inserted: 1, updated: 0, skipped: 0 });

    const [dana] = await db.select().from(danaTable).where(eq(danaTable.prodiId, prodiId));
    expect(dana?.status).toBe('draft');
    expect(dana?.kind).toBe('sumber');
    expect(dana?.labelCustom).toBe('Hibah Riset Internal');

    const yearRows = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, dana!.id));
    expect(yearRows).toHaveLength(3);

    const [flag] = await db
      .select()
      .from(periodTableFlagTable)
      .where(and(eq(periodTableFlagTable.periodId, periodId), eq(periodTableFlagTable.tableCode, '1.A.2')));
    expect(flag?.isNihil).toBe(false);
  });

  it('merges 2b4 and 2b5 into the same lulusan row without clobbering sibling columns', async () => {
    await createPeriod('open');

    const buf2b4 = await makeWorkbookBuffer(
      ['Tahun Lulus', 'Jumlah Lulusan', 'Jumlah Terlacak', 'Rata-rata Waktu Tunggu (Bulan)'],
      [['TS-2', 80, 70, 3.25]],
    );
    const prev2b4 = (await (await previewTableImportHandler(makePreviewRequest('2b4', buf2b4), { params: Promise.resolve({ key: '2b4' }) })).json()) as ImportPreview;
    const comm2b4 = await commitTableImportAction({ jobId: prev2b4.jobId, updateExisting: false });
    expect(comm2b4.ok).toBe(true);

    const buf2b5 = await makeWorkbookBuffer(
      ['Tahun Lulus', 'Jumlah Lulusan', 'Jumlah Terlacak', 'Bidang Infokom', 'Bidang Non-Infokom', 'Lingkup Multinasional/Internasional', 'Lingkup Nasional', 'Lingkup Wirausaha'],
      [['TS-2', 80, 70, 55, 15, 10, 55, 5]],
    );
    const prev2b5 = (await (await previewTableImportHandler(makePreviewRequest('2b5', buf2b5), { params: Promise.resolve({ key: '2b5' }) })).json()) as ImportPreview;
    expect(prev2b5.validCount).toBe(1);
    const comm2b5 = await commitTableImportAction({ jobId: prev2b5.jobId, updateExisting: false });
    expect(comm2b5.ok).toBe(true);

    const [lulusan] = await db
      .select()
      .from(lulusanTable)
      .where(and(eq(lulusanTable.prodiId, prodiId), eq(lulusanTable.academicYearId, ts2YearId)));
    expect(lulusan?.rataTungguBulan).toBe('3.25');
    expect(lulusan?.infokom).toBe(55);
    expect(lulusan?.nonInfokom).toBe(15);
    expect(lulusan?.wirausaha).toBe(5);
    expect(lulusan?.status).toBe('draft');
  });

  it('imports 2b1 MK-PL pairs and touches kurikulum_pemetaan', async () => {
    const periodId = await createPeriod('open');
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'SI101', nama: 'Pengantar SI', sks: 3, semester: 1 });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL-01', deskripsi: 'Analis Sistem', sort: 1 });

    const buf = await makeWorkbookBuffer(['Kode Mata Kuliah', 'Kode Profil Lulusan'], [['SI101', 'PL-01']]);
    const prev = (await (await previewTableImportHandler(makePreviewRequest('2b1', buf), { params: Promise.resolve({ key: '2b1' }) })).json()) as ImportPreview;
    expect(prev.validCount).toBe(1);

    const comm = await commitTableImportAction({ jobId: prev.jobId, updateExisting: false });
    expect(comm.ok).toBe(true);

    const pairs = await db.select().from(mkPlTable);
    expect(pairs).toHaveLength(1);
    const [pemetaan] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(pemetaan?.status).toBe('draft');
  });

  it('commits K3/K4 prasarana 3a1 then 4a1 by upserting usage flags without duplicating the room', async () => {
    await createPeriod('open');

    const headers = ['Nama Prasarana', 'Daya Tampung', 'Luas Ruang (m2)', 'Kepemilikan', 'Lisensi', 'Perangkat'];
    const rowValues = ['Lab Riset Terpadu', 30, '96.00', 'M', 'L', 'Server + Workstation'];

    const buf3a1 = await makeWorkbookBuffer(headers, [rowValues]);
    const prev3a1 = (await (await previewTableImportHandler(makePreviewRequest('3a1', buf3a1), { params: Promise.resolve({ key: '3a1' }) })).json()) as ImportPreview;
    expect(prev3a1.validCount).toBe(1);
    const comm3a1 = await commitTableImportAction({ jobId: prev3a1.jobId, updateExisting: false });
    expect(comm3a1.ok).toBe(true);

    const buf4a1 = await makeWorkbookBuffer(headers, [rowValues]);
    const prev4a1 = (await (await previewTableImportHandler(makePreviewRequest('4a1', buf4a1), { params: Promise.resolve({ key: '4a1' }) })).json()) as ImportPreview;
    expect(prev4a1.duplicateCount).toBe(1);
    const comm4a1 = await commitTableImportAction({ jobId: prev4a1.jobId, updateExisting: true });
    expect(comm4a1.ok).toBe(true);
    if (!comm4a1.ok) throw new Error('expected ok');
    expect(comm4a1.data).toEqual({ inserted: 0, updated: 1, skipped: 0 });

    const rooms = await db.select().from(prasaranaTable).where(eq(prasaranaTable.prodiId, prodiId));
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.usePenelitian).toBe(true);
    expect(rooms[0]?.usePkm).toBe(true);
    expect(rooms[0]?.usePendidikan).toBe(false);
    expect(rooms[0]?.status).toBe('draft');
  });

  it('rejects LKPS imports when period is absent or locked while still allowing Master Data', async () => {
    const lkpsBuf = await makeWorkbookBuffer(['Sumber Pendanaan', 'Sumber Lainnya', 'TS-2 (Rp)', 'TS-1 (Rp)', 'TS (Rp)'], [['', 'Sumber Uji', 1, 2, 3]]);

    // Absent period
    const absentRes = await previewTableImportHandler(makePreviewRequest('1a2', lkpsBuf), { params: Promise.resolve({ key: '1a2' }) });
    expect(absentRes.status).toBe(409);

    // Locked period
    await createPeriod('locked');
    const lockedRes = await previewTableImportHandler(makePreviewRequest('1a2', lkpsBuf), { params: Promise.resolve({ key: '1a2' }) });
    expect(lockedRes.status).toBe(409);

    // Master data still works while period is locked
    const mitraBuf = await makeWorkbookBuffer(['Nama Mitra', 'Jenis Mitra', 'Negara'], [['PT Tetap Aktif', '', 'Indonesia']]);
    const masterRes = await previewTableImportHandler(makePreviewRequest('mitra', mitraBuf), { params: Promise.resolve({ key: 'mitra' }) });
    expect(masterRes.status).toBe(200);
  });

  it('rejects unauthenticated callers and callers without import.run capability', async () => {
    getSessionUser.mockResolvedValue(null);
    const unauthRes = await downloadTableTemplateHandler(new Request('http://localhost:3000/api/import/tabel/mitra/template'), {
      params: Promise.resolve({ key: 'mitra' }),
    });
    expect(unauthRes.status).toBe(401);

    getSessionUser.mockResolvedValue(makeActor(actorId, prodiId, []));
    const forbiddenRes = await downloadTableTemplateHandler(new Request('http://localhost:3000/api/import/tabel/mitra/template'), {
      params: Promise.resolve({ key: 'mitra' }),
    });
    expect(forbiddenRes.status).toBe(403);
  });
});
