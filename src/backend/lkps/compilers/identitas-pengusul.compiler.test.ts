import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BodyRow } from '@shared/types/table-model.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { fileTable } from '../../db/tables/file.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileIdentitasPengusul } from './identitas-pengusul.compiler';

const db = getTestDb();
const USER_ID = 'pengusul-compiler-cmp';
const FILE_PREFIX = 'pengusul-cmp/';
let prodiId: string;
let peringkatId: string;
let period: ResolvedPeriod;

/** Every field of PRD §8.1 filled, so the golden model has no accidental "—". */
function completeRecord(status: 'draft' | 'submitted' | 'verified' | 'returned') {
  return {
    prodiId,
    periodId: period.id,
    status,
    perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
    upps: 'Fakultas Biosains, Teknologi, dan Inovasi',
    jenisProgram: 'Sarjana',
    namaPs: 'Sistem Informasi',
    alamat: '[Alamat UPPS]',
    telepon: '[Nomor Telepon]',
    email: 'si@lkps.local',
    website: 'https://si.lkps.local',
    skPtNomor: '[Nomor SK Pendirian PT]',
    skPtTanggal: '1960-06-01',
    skPtPejabat: '[Pejabat SK Pendirian PT]',
    skPsNomor: '[Nomor SK Pembukaan PS]',
    skPsTanggal: '2019-08-15',
    skPsPejabat: '[Pejabat SK Pembukaan PS]',
    tahunPertama: 2019,
    peringkatId,
    skAkreditasiNomor: '[Nomor SK BAN-PT]',
  };
}

function labelRow(label: string, value: string | null, entry: BodyRow['entry'] | undefined): BodyRow {
  return {
    variant: 'data',
    cells: [
      { v: label, kind: 'text', align: 'left' },
      { v: value, kind: 'text', align: 'left' },
    ],
    ...(entry ? { entry } : {}),
  };
}

/** The sheet PRD §8.1 specifies, verbatim, with every value filled from `completeRecord`. */
function expectedSheet(entry: BodyRow['entry'] | undefined, attachments: { fileId: string; name: string }[]) {
  return {
    code: 'Identitas',
    title: 'Identitas Pengusul',
    header: [[{ label: 'Keterangan' }, { label: 'Isian' }]],
    columnCount: 2,
    rows: [
      labelRow('Perguruan Tinggi', 'Universitas Katolik Indonesia Atma Jaya', entry),
      labelRow('Unit Pengelola Program Studi', 'Fakultas Biosains, Teknologi, dan Inovasi', entry),
      labelRow('Jenis Program', 'Sarjana', entry),
      labelRow('Nama Program Studi', 'Sistem Informasi', entry),
      labelRow('Alamat', '[Alamat UPPS]', entry),
      labelRow('Nomor Telepon', '[Nomor Telepon]', entry),
      labelRow('E-Mail dan Website', 'si@lkps.local\nhttps://si.lkps.local', entry),
      labelRow('Nomor SK Pendirian PT', '[Nomor SK Pendirian PT]', entry),
      labelRow('Tanggal SK Pendirian PT', '01-06-1960', entry),
      labelRow('Pejabat Penandatangan SK Pendirian PT', '[Pejabat SK Pendirian PT]', entry),
      labelRow('Nomor SK Pembukaan PS', '[Nomor SK Pembukaan PS]', entry),
      labelRow('Tanggal SK Pembukaan PS', '15-08-2019', entry),
      labelRow('Pejabat Penandatangan SK Pembukaan PS', '[Pejabat SK Pembukaan PS]', entry),
      labelRow('Tahun Pertama Kali Menerima Mahasiswa', '2019', entry),
      labelRow('Peringkat Terbaru Akreditasi PS', 'Baik Sekali', entry),
      labelRow('Nomor SK BAN-PT', '[Nomor SK BAN-PT]', entry),
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Pendirian PT', kind: 'text', align: 'left' },
          { v: attachments[0]!.name, kind: 'evidence', align: 'left', evidence: [attachments[0]] },
        ],
      },
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Pembukaan PS', kind: 'text', align: 'left' },
          { v: attachments[1]!.name, kind: 'evidence', align: 'left', evidence: [attachments[1]] },
        ],
      },
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Akreditasi PS terbaru', kind: 'text', align: 'left' },
          { v: attachments[2]!.name, kind: 'evidence', align: 'left', evidence: [attachments[2]] },
        ],
      },
    ],
    footer: [],
    notes: [
      'Keterangan:',
      '1) Lampirkan salinan Surat Keputusan Pendirian Perguruan Tinggi.',
      '2) Lampirkan salinan Surat Keputusan Pembukaan Program Studi.',
      '3) Lampirkan salinan Surat Keputusan Akreditasi Program Studi terbaru.',
    ],
  };
}

async function insertAttachments(): Promise<{ fileId: string; name: string }[]> {
  const kinds = [
    { kind: 'sk_pendirian' as const, name: 'sk-pendirian.pdf' },
    { kind: 'sk_pembukaan' as const, name: 'sk-pembukaan.pdf' },
    { kind: 'sk_akreditasi' as const, name: 'sk-akreditasi.pdf' },
  ];

  const inserted: { fileId: string; name: string }[] = [];
  for (const entry of kinds) {
    // `file` is unique on (prodi_id, sha256); a fresh digest per insert keeps repeated cases from
    // colliding with the rows an earlier case left behind.
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `${FILE_PREFIX}${entry.kind}.pdf`, originalName: entry.name, mime: 'application/pdf', sizeBytes: 1024, sha256: randomUUID() })
      .returning({ id: fileTable.id });
    await db.insert(periodAttachmentTable).values({ periodId: period.id, kind: entry.kind, fileId: file!.id, createdBy: USER_ID });
    inserted.push({ fileId: file!.id, name: entry.name });
  }
  return inserted;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [peringkat] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.label, 'Baik Sekali')).limit(1);
  peringkatId = peringkat!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Pengusul Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable).where(like(fileTable.storageKey, `${FILE_PREFIX}%`));
  await db.delete(identitasPengusulTable);
});

// The blobs this file writes outlive it, and a stray `period_attachment` row blocks the next
// file's `lkps_period` cleanup, so both go here as well as in `beforeEach`.
afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable).where(like(fileTable.storageKey, `${FILE_PREFIX}%`));
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
});

describe('compileIdentitasPengusul', () => {
  it('compiles the two-column Keterangan/Isian sheet of a verified record in export mode', async () => {
    const [record] = await db.insert(identitasPengusulTable).values(completeRecord('verified')).returning({ id: identitasPengusulTable.id });
    const attachments = await insertAttachments();

    const model = await compileIdentitasPengusul(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual(expectedSheet({ entityType: 'identitas_pengusul', id: record!.id, status: 'verified' }, attachments));
  });

  it('compiles a submitted record in preview mode and carries its submitted status on every row', async () => {
    const [record] = await db.insert(identitasPengusulTable).values(completeRecord('submitted')).returning({ id: identitasPengusulTable.id });
    const attachments = await insertAttachments();

    const model = await compileIdentitasPengusul(db, { prodiId, period, mode: 'preview' });

    expect(model).toEqual(expectedSheet({ entityType: 'identitas_pengusul', id: record!.id, status: 'submitted' }, attachments));
  });

  it('leaves every Isian empty in export mode while the record is only submitted', async () => {
    await db.insert(identitasPengusulTable).values(completeRecord('submitted'));

    const model = await compileIdentitasPengusul(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toHaveLength(19);
    expect(model.rows.slice(0, 16).map((row) => row.cells[1]!.v)).toEqual(Array.from({ length: 16 }, () => null));
    expect(model.rows.every((row) => row.entry === undefined)).toBe(true);
    expect(model.header).toEqual([[{ label: 'Keterangan' }, { label: 'Isian' }]]);
    expect(model.notes).toHaveLength(4);
  });

  it('ignores a draft record and a soft-deleted record in preview mode', async () => {
    await db.insert(identitasPengusulTable).values(completeRecord('draft'));

    expect((await compileIdentitasPengusul(db, { prodiId, period, mode: 'preview' })).rows.slice(0, 16).every((row) => row.cells[1]!.v === null)).toBe(true);

    await db.delete(identitasPengusulTable);
    await db.insert(identitasPengusulTable).values({ ...completeRecord('verified'), deletedAt: new Date() });

    expect((await compileIdentitasPengusul(db, { prodiId, period, mode: 'preview' })).rows.slice(0, 16).every((row) => row.cells[1]!.v === null)).toBe(true);
  });

  it('renders a missing attachment as "—" rather than an empty cell', async () => {
    await db.insert(identitasPengusulTable).values(completeRecord('verified'));

    const model = await compileIdentitasPengusul(db, { prodiId, period, mode: 'export' });

    expect(model.rows.slice(16)).toEqual([
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Pendirian PT', kind: 'text', align: 'left' },
          { v: null, kind: 'evidence', align: 'left' },
        ],
      },
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Pembukaan PS', kind: 'text', align: 'left' },
          { v: null, kind: 'evidence', align: 'left' },
        ],
      },
      {
        variant: 'data',
        cells: [
          { v: 'Lampiran: SK Akreditasi PS terbaru', kind: 'text', align: 'left' },
          { v: null, kind: 'evidence', align: 'left' },
        ],
      },
    ]);
  });
});
