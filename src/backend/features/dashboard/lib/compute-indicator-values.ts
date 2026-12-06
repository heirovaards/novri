import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { loadVerifiedLulusan } from '../../kriteria-2/lib/load-verified-lulusan';
import { loadVerifiedMhsData } from '../../kriteria-2/lib/load-verified-mhs-data';
import { weightedAverage } from '../../../lkps/compilers/helpers/weighted-average';
import { computeEwmpTotal } from '../../../lkps/compilers/helpers/compute-ewmp-total';
import { ewmpTable } from '../../../db/tables/ewmp.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type IndicatorValue = { label: string; value: string | null; basis: string };

function formatDec(value: number, decimals: number): string {
  return value.toLocaleString('id-ID', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function ratio(numerator: number, denominator: number | null, decimals: number): string | null {
  if (!denominator) return null;
  return `${formatDec(numerator / denominator, decimals)} : 1`;
}

async function countDtpr(tx: typeof db | Tx, prodiId: string, academicYearId: string): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(dosenYearTable)
    .innerJoin(dosenTable, eq(dosenTable.id, dosenYearTable.dosenId))
    .where(and(eq(dosenTable.prodiId, prodiId), isNull(dosenTable.archivedAt), eq(dosenYearTable.academicYearId, academicYearId), eq(dosenYearTable.isDtpr, true)));
  return row?.total ?? 0;
}

async function countVerifiedTridharma(tx: typeof db | Tx, prodiId: string, kind: 'penelitian' | 'pkm'): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(tridharmaTable)
    .where(and(eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, kind), eq(tridharmaTable.status, 'verified'), isNull(tridharmaTable.deletedAt)));
  return row?.total ?? 0;
}

async function countVerifiedPublikasi(tx: typeof db | Tx, prodiId: string, yearIds: string[]): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(publikasiTable)
    .where(and(eq(publikasiTable.prodiId, prodiId), inArray(publikasiTable.academicYearId, yearIds), eq(publikasiTable.status, 'verified'), isNull(publikasiTable.deletedAt)));
  return row?.total ?? 0;
}

async function averageEwmpTotal(tx: typeof db | Tx, prodiId: string, academicYearId: string): Promise<number | null> {
  const rows = await tx
    .select()
    .from(ewmpTable)
    .where(and(eq(ewmpTable.prodiId, prodiId), eq(ewmpTable.academicYearId, academicYearId), eq(ewmpTable.status, 'verified'), isNull(ewmpTable.deletedAt)));

  const totals = rows.map((row) => computeEwmpTotal(row)).filter((total): total is number => total !== null);
  if (totals.length === 0) return null;
  return totals.reduce((sum, total) => sum + total, 0) / totals.length;
}

/**
 * PRD §11's ten raw dashboard indicators, from verified data of the active period only — no
 * colour, threshold or target (D-01). `value: null` renders "—" (a zero divisor or a missing
 * source), exactly PRD §11's own rule.
 *
 * Four rows reuse an existing, already-tested helper verbatim (`loadVerifiedMhsData`,
 * `loadVerifiedLulusan`, `weightedAverage`, `computeEwmpTotal`); the other six (DTPR count, the
 * two `n : 1` ratios, and the three per-DTPR counts) are this function's own job, since nothing
 * else in the codebase needed them before the dashboard did.
 */
export async function computeIndicatorValues(tx: typeof db | Tx, prodiId: string, period: ResolvedPeriod): Promise<IndicatorValue[]> {
  const yearIds = [period.ts2.id, period.ts1.id, period.ts.id];

  const [jumlahDtpr, mhsAtTs, ewmpAvg, penelitianCount, publikasiCount, pkmCount, lulusanByYear] = await Promise.all([
    countDtpr(tx, prodiId, period.ts.id),
    loadVerifiedMhsData(tx, prodiId, [period.ts.id]),
    averageEwmpTotal(tx, prodiId, period.ts.id),
    countVerifiedTridharma(tx, prodiId, 'penelitian'),
    countVerifiedPublikasi(tx, prodiId, yearIds),
    countVerifiedTridharma(tx, prodiId, 'pkm'),
    loadVerifiedLulusan(tx, prodiId, yearIds),
  ]);

  const mhs = mhsAtTs[period.ts.id];
  const lulusanRows = yearIds.map((yearId) => lulusanByYear[yearId]).filter((row): row is NonNullable<typeof row> => row !== null);

  const masaTunggu = weightedAverage(lulusanRows.map((row) => ({ value: row.rataTungguBulan, weight: row.jumlahTerlacak })));
  const totalTerlacak = lulusanRows.reduce((sum, row) => sum + row.jumlahTerlacak, 0);
  const totalInfokom = lulusanRows.reduce((sum, row) => sum + row.infokom, 0);

  return [
    { label: 'Jumlah DTPR (TS)', value: String(jumlahDtpr), basis: `Dosen flagged DTPR, ${period.ts.label}` },
    { label: 'Mahasiswa aktif (TS)', value: mhs ? String(mhs.totalAktif) : null, basis: `Tabel 2.A.1, ${period.ts.label}` },
    { label: 'Rasio pendaftar : mahasiswa baru (TS)', value: mhs ? ratio(mhs.pendaftar, mhs.totalBaru, 1) : null, basis: `Tabel 2.A.1, ${period.ts.label}` },
    { label: 'Rasio mahasiswa aktif : DTPR (TS)', value: mhs ? ratio(mhs.totalAktif, jumlahDtpr, 1) : null, basis: `Tabel 2.A.1 ÷ Jumlah DTPR, ${period.ts.label}` },
    { label: 'Rata-rata EWMP (TS)', value: ewmpAvg === null ? null : formatDec(ewmpAvg, 2), basis: `Tabel 1.A.4, ${period.ts.label}` },
    { label: 'Penelitian per DTPR (TS-2..TS)', value: jumlahDtpr === 0 ? null : formatDec(penelitianCount / jumlahDtpr, 2), basis: 'Tabel 3.A.2 ÷ Jumlah DTPR' },
    { label: 'Publikasi per DTPR (TS-2..TS)', value: jumlahDtpr === 0 ? null : formatDec(publikasiCount / jumlahDtpr, 2), basis: 'Tabel 3.C.2 ÷ Jumlah DTPR' },
    { label: 'PkM per DTPR (TS-2..TS)', value: jumlahDtpr === 0 ? null : formatDec(pkmCount / jumlahDtpr, 2), basis: 'Tabel 4.A.2 ÷ Jumlah DTPR' },
    { label: 'Rata-rata masa tunggu lulusan (bulan)', value: masaTunggu.v === null ? null : formatDec(Number(masaTunggu.v), 2), basis: 'Data Lulusan, TS-2..TS (footer Tabel 2.B.4)' },
    { label: 'Lulusan bekerja di bidang Infokom', value: totalTerlacak === 0 ? null : `${formatDec((totalInfokom / totalTerlacak) * 100, 1)}%`, basis: 'Tabel 2.B.5, TS-2..TS' },
  ];
}
