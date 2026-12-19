import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { db } from '../../../db/client';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { findOpenPeriod } from '../../period/lib/find-open-period';
import { resolvePeriodYears } from '../../period/lib/resolve-period-years';
import type {
  TableImportAcademicYearEntry,
  TableImportContext,
  TableImportCplEntry,
  TableImportCpmkEntry,
  TableImportDb,
  TableImportDosenEntry,
  TableImportMahasiswaEntry,
  TableImportMataKuliahEntry,
  TableImportMitraEntry,
  TableImportProfilLulusanEntry,
  TableImportRefOption,
  TableImportTridharmaEntry,
} from './table-import-spec.type';

const ALL_REF_OPTION_TYPES = Object.keys(refOptionTypeLabels) as RefOptionType[];

/**
 * Loads all lookup maps needed for template dropdowns, row validation, and atomic commit in one
 * batched pass so individual table import specs never duplicate master/reference queries.
 */
export async function loadTableImportContext(
  prodiId: string,
  options?: { period?: ResolvedPeriod | null; dbClient?: TableImportDb },
): Promise<TableImportContext> {
  const client = options?.dbClient ?? db;

  const period =
    options?.period !== undefined
      ? options.period
      : await (async () => {
          const open = await findOpenPeriod(client, prodiId);
          return open ? resolvePeriodYears(client, open) : null;
        })();

  // A Drizzle transaction (`tx`) wraps a single pg PoolClient; firing concurrent queries on one
  // client triggers pg's deprecation warning and breaks in pg@9, so run sequentially when inside tx.
  const qAcademicYears = () => client.select().from(academicYearTable).orderBy(asc(academicYearTable.startYear));
  const qRefs = () =>
    client
      .select({ id: refOptionTable.id, type: refOptionTable.type, label: refOptionTable.label })
      .from(refOptionTable)
      .where(and(eq(refOptionTable.active, true), or(isNull(refOptionTable.prodiId), eq(refOptionTable.prodiId, prodiId))))
      .orderBy(asc(refOptionTable.sort), asc(refOptionTable.label));
  const qDosen = () =>
    client
      .select({ id: dosenTable.id, nidn: dosenTable.nidn, nama: dosenTable.nama })
      .from(dosenTable)
      .where(and(eq(dosenTable.prodiId, prodiId), isNull(dosenTable.archivedAt)))
      .orderBy(asc(dosenTable.nama));
  const qDosenYear = () =>
    period
      ? client
          .select({ dosenId: dosenYearTable.dosenId, isDtpr: dosenYearTable.isDtpr })
          .from(dosenYearTable)
          .where(eq(dosenYearTable.academicYearId, period.ts.id))
      : Promise.resolve([]);
  const qMahasiswa = () =>
    client
      .select({ id: mahasiswaTable.id, nim: mahasiswaTable.nim, nama: mahasiswaTable.nama })
      .from(mahasiswaTable)
      .where(eq(mahasiswaTable.prodiId, prodiId))
      .orderBy(asc(mahasiswaTable.nim));
  const qMitra = () =>
    client
      .select({ id: mitraTable.id, nama: mitraTable.nama })
      .from(mitraTable)
      .where(and(eq(mitraTable.prodiId, prodiId), isNull(mitraTable.archivedAt)))
      .orderBy(asc(mitraTable.nama));
  const qMk = () =>
    client
      .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode, nama: mataKuliahTable.nama, sks: mataKuliahTable.sks, semester: mataKuliahTable.semester })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, prodiId), isNull(mataKuliahTable.archivedAt)))
      .orderBy(asc(mataKuliahTable.semester), asc(mataKuliahTable.kode));
  const qPl = () =>
    client
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode, deskripsi: profilLulusanTable.deskripsi })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.sort), asc(profilLulusanTable.kode));
  const qCpl = () =>
    client
      .select({ id: cplTable.id, kode: cplTable.kode, deskripsi: cplTable.deskripsi })
      .from(cplTable)
      .where(and(eq(cplTable.prodiId, prodiId), isNull(cplTable.archivedAt)))
      .orderBy(asc(cplTable.sort), asc(cplTable.kode));
  const qCpmk = () =>
    client
      .select({
        id: cpmkTable.id,
        cplId: cpmkTable.cplId,
        cplKode: cplTable.kode,
        kode: cpmkTable.kode,
        deskripsi: cpmkTable.deskripsi,
      })
      .from(cpmkTable)
      .innerJoin(cplTable, eq(cpmkTable.cplId, cplTable.id))
      .where(and(eq(cplTable.prodiId, prodiId), isNull(cplTable.archivedAt), isNull(cpmkTable.archivedAt)))
      .orderBy(asc(cplTable.sort), asc(cpmkTable.sort), asc(cpmkTable.kode));
  const qTridharma = () =>
    client
      .select({ id: tridharmaTable.id, kind: tridharmaTable.kind, judul: tridharmaTable.judul })
      .from(tridharmaTable)
      .where(and(eq(tridharmaTable.prodiId, prodiId), isNull(tridharmaTable.deletedAt)));
  const qKetua = () =>
    client
      .select({ tridharmaId: tridharmaDosenTable.tridharmaId, dosenId: tridharmaDosenTable.dosenId })
      .from(tridharmaDosenTable)
      .where(eq(tridharmaDosenTable.peran, 'ketua'));

  const isTx = options?.dbClient !== undefined && options.dbClient !== db;
  const [
    academicYearRows,
    refRows,
    dosenRows,
    dosenYearRows,
    mahasiswaRows,
    mitraRows,
    mkRows,
    plRows,
    cplRows,
    cpmkRows,
    tridharmaRows,
    ketuaRows,
  ] = isTx
    ? [
        await qAcademicYears(),
        await qRefs(),
        await qDosen(),
        await qDosenYear(),
        await qMahasiswa(),
        await qMitra(),
        await qMk(),
        await qPl(),
        await qCpl(),
        await qCpmk(),
        await qTridharma(),
        await qKetua(),
      ]
    : await Promise.all([qAcademicYears(), qRefs(), qDosen(), qDosenYear(), qMahasiswa(), qMitra(), qMk(), qPl(), qCpl(), qCpmk(), qTridharma(), qKetua()]);

  const academicYearsByLabel = new Map<string, TableImportAcademicYearEntry>();
  const academicYearsByStartYear = new Map<number, TableImportAcademicYearEntry>();
  for (const year of academicYearRows) {
    academicYearsByLabel.set(year.label.toLowerCase(), year);
    academicYearsByStartYear.set(year.startYear, year);
  }

  const refByType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const refLabelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of ALL_REF_OPTION_TYPES) {
    refByType[type] = [];
    refLabelMapByType[type] = new Map();
  }
  for (const row of refRows) {
    const type = row.type as RefOptionType;
    if (!(type in refByType)) continue;
    const option: TableImportRefOption = { id: row.id, label: row.label };
    refByType[type].push(option);
    refLabelMapByType[type].set(row.label.trim().toLowerCase(), option);
  }

  const dtprDosenIds = new Set(dosenYearRows.filter((row) => row.isDtpr).map((row) => row.dosenId));
  const dosenAll: TableImportDosenEntry[] = dosenRows.map((row) => ({
    id: row.id,
    nidn: row.nidn,
    nama: row.nama,
    isDtprTs: dtprDosenIds.has(row.id),
  }));
  const dosenByNidn = new Map<string, TableImportDosenEntry>();
  const dosenByNama = new Map<string, TableImportDosenEntry>();
  for (const entry of dosenAll) {
    dosenByNidn.set(entry.nidn.trim(), entry);
    dosenByNama.set(entry.nama.trim().toLowerCase(), entry);
  }

  const mahasiswaByNim = new Map<string, TableImportMahasiswaEntry>();
  for (const row of mahasiswaRows) {
    mahasiswaByNim.set(row.nim.trim(), row);
  }

  const mitraByNama = new Map<string, TableImportMitraEntry>();
  for (const row of mitraRows) {
    mitraByNama.set(row.nama.trim().toLowerCase(), row);
  }

  const mkByKode = new Map<string, TableImportMataKuliahEntry>();
  for (const row of mkRows) {
    mkByKode.set(row.kode.trim().toLowerCase(), row);
  }

  const plByKode = new Map<string, TableImportProfilLulusanEntry>();
  for (const row of plRows) {
    plByKode.set(row.kode.trim().toLowerCase(), row);
  }

  const cplByKode = new Map<string, TableImportCplEntry>();
  for (const row of cplRows) {
    cplByKode.set(row.kode.trim().toLowerCase(), row);
  }

  const cpmkByKode = new Map<string, TableImportCpmkEntry[]>();
  const cpmkByCplAndKode = new Map<string, TableImportCpmkEntry>();
  for (const row of cpmkRows) {
    const lowerKode = row.kode.trim().toLowerCase();
    const list = cpmkByKode.get(lowerKode) ?? [];
    list.push(row);
    cpmkByKode.set(lowerKode, list);
    cpmkByCplAndKode.set(`${row.cplKode.trim().toLowerCase()}::${lowerKode}`, row);
  }

  const ketuaByTridharma = new Map<string, string>();
  for (const row of ketuaRows) {
    ketuaByTridharma.set(row.tridharmaId, row.dosenId);
  }

  const tridharmaAll: TableImportTridharmaEntry[] = [];
  const tridharmaByKindAndJudul = new Map<string, TableImportTridharmaEntry>();
  for (const row of tridharmaRows) {
    if (!row.judul) continue;
    const entry: TableImportTridharmaEntry = {
      id: row.id,
      kind: row.kind,
      judul: row.judul,
      ketuaDosenId: ketuaByTridharma.get(row.id) ?? null,
    };
    tridharmaAll.push(entry);
    tridharmaByKindAndJudul.set(`${row.kind}::${row.judul.trim().toLowerCase()}`, entry);
  }

  return {
    prodiId,
    period,
    academicYears: {
      all: academicYearRows,
      byLabel: academicYearsByLabel,
      byStartYear: academicYearsByStartYear,
    },
    refOptions: {
      byType: refByType,
      labelMapByType: refLabelMapByType,
    },
    dosen: {
      all: dosenAll,
      byNidn: dosenByNidn,
      byNama: dosenByNama,
    },
    mahasiswa: {
      all: mahasiswaRows,
      byNim: mahasiswaByNim,
    },
    mitra: {
      all: mitraRows,
      byNama: mitraByNama,
    },
    mataKuliah: {
      all: mkRows,
      byKode: mkByKode,
    },
    profilLulusan: {
      all: plRows,
      byKode: plByKode,
    },
    cpl: {
      all: cplRows,
      byKode: cplByKode,
    },
    cpmk: {
      all: cpmkRows,
      byKode: cpmkByKode,
      byCplAndKode: cpmkByCplAndKode,
    },
    tridharma: {
      all: tridharmaAll,
      byKindAndJudul: tridharmaByKindAndJudul,
    },
  };
}
