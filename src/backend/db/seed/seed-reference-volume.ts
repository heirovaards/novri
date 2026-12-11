import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getStorage } from '../../storage/get-storage';
import { user } from '../auth-schema';
import { academicYearTable } from '../tables/academic-year.table';
import { dosenTable } from '../tables/dosen.table';
import { dosenYearTable } from '../tables/dosen-year.table';
import { evidenceLinkTable } from '../tables/evidence-link.table';
import { fileTable } from '../tables/file.table';
import { hkiTable } from '../tables/hki.table';
import { lkpsPeriodTable } from '../tables/lkps-period.table';
import { mahasiswaTable } from '../tables/mahasiswa.table';
import { prodiTable } from '../tables/prodi.table';
import { publikasiTable } from '../tables/publikasi.table';
import { refOptionTable } from '../tables/ref-option.table';
import { tridharmaDanaTable } from '../tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../tables/tridharma-dosen.table';
import { tridharmaTable } from '../tables/tridharma.table';

const SAMPLE_PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);

const REF_DOSEN_COUNT = 50;
const REF_MAHASISWA_COUNT = 1_000;
const REF_TRIDHARMA_COUNT = 500; // 250 penelitian + 250 pkm
const REF_PUBLIKASI_COUNT = 250;
const REF_HKI_COUNT = 250;
const REF_FILE_COUNT = 1_000;

/**
 * Seeds PRD §12 / Phase 18 reference volume (50 Dosen, 1,000 Mahasiswa, 500 Penelitian/PkM,
 * 500 Publikasi/HKI, 1,000 file rows pointing at one small stored PDF) for performance testing
 * (`pnpm db:seed -- --volume=reference`). Idempotent: returns early if sentinel Dosen exists.
 */
export async function seedReferenceVolume(db: NodePgDatabase): Promise<void> {
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  if (!prodi) return;
  const prodiId = prodi.id;

  const [sentinel] = await db
    .select({ id: dosenTable.id })
    .from(dosenTable)
    .where(and(eq(dosenTable.prodiId, prodiId), eq(dosenTable.nidn, '9000000001')))
    .limit(1);
  if (sentinel) return;

  const [period] = await db
    .select({ id: lkpsPeriodTable.id, tsYearId: lkpsPeriodTable.tsYearId })
    .from(lkpsPeriodTable)
    .where(eq(lkpsPeriodTable.prodiId, prodiId))
    .limit(1);
  if (!period) return;

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.id, period.tsYearId)).limit(1);
  if (!tsYear) return;

  const targetYears = await db
    .select()
    .from(academicYearTable)
    .where(inArray(academicYearTable.startYear, [tsYear.startYear - 2, tsYear.startYear - 1, tsYear.startYear]));
  const yearIds = targetYears.map((y) => y.id);
  if (yearIds.length === 0) return;

  const [kaprodi] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'kaprodi@lkps.local')).limit(1);
  const kaprodiId = kaprodi?.id ?? null;

  const [hibahPenelitian] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hibah_penelitian')).limit(1);
  const [hibahPkm] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hibah_pkm')).limit(1);
  const [jenisHki] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki')).limit(1);

  // 1. 50 Dosen + dosen_year DTPR flags across TS-2..TS
  const insertedDosen = await db
    .insert(dosenTable)
    .values(
      Array.from({ length: REF_DOSEN_COUNT }, (_, i) => ({
        prodiId,
        nidn: `900000${String(i + 1).padStart(4, '0')}`,
        nama: `[Dosen Ref ${String(i + 1).padStart(2, '0')}]`,
        pendidikanTerakhir: i % 2 === 0 ? ('S3' as const) : ('S2' as const),
        jabatanFungsional: i % 3 === 0 ? ('Lektor Kepala' as const) : ('Lektor' as const),
      })),
    )
    .returning({ id: dosenTable.id });

  await db.insert(dosenYearTable).values(
    insertedDosen.flatMap((dosen) =>
      yearIds.map((academicYearId) => ({
        dosenId: dosen.id,
        academicYearId,
        isDtpr: true,
      })),
    ),
  );

  // 2. 1,000 Mahasiswa (batched)
  const mahasiswaRows = Array.from({ length: REF_MAHASISWA_COUNT }, (_, i) => ({
    prodiId,
    nim: `992025${String(i + 1).padStart(4, '0')}`,
    nama: `[Mahasiswa Ref ${i + 1}]`,
    angkatanYearId: yearIds[i % yearIds.length]!,
    jalur: i % 5 === 0 ? ('rpl' as const) : ('reguler' as const),
    isAfirmasi: i % 20 === 0,
    isKebutuhanKhusus: false,
    status: 'aktif' as const,
  }));
  for (let start = 0; start < mahasiswaRows.length; start += 250) {
    await db.insert(mahasiswaTable).values(mahasiswaRows.slice(start, start + 250));
  }

  // 3. 1,000 file rows all pointing at one small stored PDF blob
  const sharedStorageKey = `${prodiId}/2026/12/reference-volume-sample.pdf`;
  await getStorage().put(sharedStorageKey, SAMPLE_PDF_BYTES, 'application/pdf');

  const insertedFiles: { id: string }[] = [];
  for (let start = 0; start < REF_FILE_COUNT; start += 250) {
    const batch = await db
      .insert(fileTable)
      .values(
        Array.from({ length: Math.min(250, REF_FILE_COUNT - start) }, (_, offset) => {
          const idx = start + offset + 1;
          return {
            prodiId,
            storageKey: sharedStorageKey,
            originalName: `bukti-ref-${String(idx).padStart(4, '0')}.pdf`,
            mime: 'application/pdf',
            sizeBytes: SAMPLE_PDF_BYTES.byteLength,
            sha256: `ref-vol-sha256-${String(idx).padStart(6, '0')}`,
            uploadedBy: kaprodiId,
          };
        }),
      )
      .returning({ id: fileTable.id });
    insertedFiles.push(...batch);
  }

  // 4. 500 Penelitian/PkM (250 penelitian + 250 pkm), each with ketua + funding + linked evidence
  const now = new Date('2026-03-01T09:00:00Z');
  const insertedTridharma: { id: string; kind: 'penelitian' | 'pkm'; dosenId: string }[] = [];
  for (let start = 0; start < REF_TRIDHARMA_COUNT; start += 100) {
    const chunk = Array.from({ length: Math.min(100, REF_TRIDHARMA_COUNT - start) }, (_, offset) => {
      const idx = start + offset;
      const kind: 'penelitian' | 'pkm' = idx < 250 ? 'penelitian' : 'pkm';
      const dosenId = insertedDosen[idx % insertedDosen.length]!.id;
      return {
        prodiId,
        ownerDosenId: dosenId,
        kind,
        judul: `[${kind === 'penelitian' ? 'Penelitian' : 'PkM'} Ref ${idx + 1}]`,
        jenisHibahId: (kind === 'penelitian' ? hibahPenelitian?.id : hibahPkm?.id) ?? null,
        sumberLingkup: idx % 3 === 0 ? ('N' as const) : idx % 3 === 1 ? ('L' as const) : ('I' as const),
        durasiTahun: 1,
        status: 'verified' as const,
        submittedAt: now,
        submittedBy: kaprodiId,
        verifiedAt: now,
        verifiedBy: kaprodiId,
      };
    });

    const rows = await db.insert(tridharmaTable).values(chunk).returning({ id: tridharmaTable.id, kind: tridharmaTable.kind, ownerDosenId: tridharmaTable.ownerDosenId });
    for (const row of rows) {
      insertedTridharma.push({ id: row.id, kind: row.kind, dosenId: row.ownerDosenId! });
    }
  }

  const tridharmaDosenRows = insertedTridharma.map((item) => ({
    tridharmaId: item.id,
    dosenId: item.dosenId,
    peran: 'ketua' as const,
  }));
  const tridharmaDanaRows = insertedTridharma.map((item, idx) => ({
    tridharmaId: item.id,
    academicYearId: yearIds[idx % yearIds.length]!,
    amountRp: 15_000_000 + (idx % 10) * 1_000_000,
  }));
  const tridharmaEvidenceRows = insertedTridharma.map((item, idx) => ({
    entityType: 'tridharma',
    entityId: item.id,
    slot: 'bukti',
    fileId: insertedFiles[idx]!.id,
    createdBy: kaprodiId,
  }));

  for (let start = 0; start < tridharmaDosenRows.length; start += 250) {
    await db.insert(tridharmaDosenTable).values(tridharmaDosenRows.slice(start, start + 250));
    await db.insert(tridharmaDanaTable).values(tridharmaDanaRows.slice(start, start + 250));
    await db.insert(evidenceLinkTable).values(tridharmaEvidenceRows.slice(start, start + 250));
  }

  // 5. 250 Publikasi + 250 HKI (total 500), each linked to an evidence file (files 500..999)
  const publikasiValues = Array.from({ length: REF_PUBLIKASI_COUNT }, (_, idx) => {
    const dosenId = insertedDosen[idx % insertedDosen.length]!.id;
    return {
      prodiId,
      ownerDosenId: dosenId,
      dosenId,
      judul: `[Publikasi Ref ${idx + 1}]`,
      jenis: idx % 3 === 0 ? ('IB' as const) : idx % 3 === 1 ? ('S1' as const) : ('S2' as const),
      academicYearId: yearIds[idx % yearIds.length]!,
      tridharmaId: insertedTridharma[idx]!.id,
      status: 'verified' as const,
      submittedAt: now,
      submittedBy: kaprodiId,
      verifiedAt: now,
      verifiedBy: kaprodiId,
    };
  });
  const insertedPublikasi = await db.insert(publikasiTable).values(publikasiValues).returning({ id: publikasiTable.id });

  await db.insert(evidenceLinkTable).values(
    insertedPublikasi.map((row, idx) => ({
      entityType: 'publikasi',
      entityId: row.id,
      slot: 'bukti',
      fileId: insertedFiles[500 + idx]!.id,
      createdBy: kaprodiId,
    })),
  );

  const hkiValues = Array.from({ length: REF_HKI_COUNT }, (_, idx) => {
    const dosenId = insertedDosen[idx % insertedDosen.length]!.id;
    const kind: 'penelitian' | 'pkm' = idx < 125 ? 'penelitian' : 'pkm';
    return {
      prodiId,
      ownerDosenId: dosenId,
      kind,
      judul: `[HKI Ref ${idx + 1}]`,
      jenisId: jenisHki?.id ?? null,
      dosenId,
      academicYearId: yearIds[idx % yearIds.length]!,
      tridharmaId: insertedTridharma[kind === 'penelitian' ? idx : 250 + (idx - 125)]!.id,
      status: 'verified' as const,
      submittedAt: now,
      submittedBy: kaprodiId,
      verifiedAt: now,
      verifiedBy: kaprodiId,
    };
  });
  const insertedHki = await db.insert(hkiTable).values(hkiValues).returning({ id: hkiTable.id });

  await db.insert(evidenceLinkTable).values(
    insertedHki.map((row, idx) => ({
      entityType: 'hki',
      entityId: row.id,
      slot: 'bukti',
      fileId: insertedFiles[750 + idx]!.id,
      createdBy: kaprodiId,
    })),
  );
}
