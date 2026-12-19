import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import { defaultScoringWeights } from '@shared/constants/default-scoring-weights';
import { scoringWeightsSchema } from '@shared/schemas/settings/scoring-weights.schema';
import type {
  AccreditationScoreResult,
  CriterionCompletenessInput,
  CriterionNumber,
  ScoringWeights,
} from '@shared/types/accreditation-score.type';
import type { EwmpSksRange } from '@shared/types/prodi-settings.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { computeEwmpTotal } from '../../../lkps/compilers/helpers/compute-ewmp-total';
import { weightedAverage } from '../../../lkps/compilers/helpers/weighted-average';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { computeAllTableStatuses } from '../../../lkps/workflow/compute-all-table-statuses';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadVerifiedLulusan } from '../../kriteria-2/lib/load-verified-lulusan';
import { loadVerifiedMhsData } from '../../kriteria-2/lib/load-verified-mhs-data';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadProdiSetting } from '../../settings/lib/load-prodi-setting';
import { computeAccreditationScore } from '../lib/compute-accreditation-score';

async function countDtpr(prodiId: string, academicYearId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(dosenYearTable)
    .innerJoin(dosenTable, eq(dosenTable.id, dosenYearTable.dosenId))
    .where(
      and(
        eq(dosenTable.prodiId, prodiId),
        isNull(dosenTable.archivedAt),
        eq(dosenYearTable.academicYearId, academicYearId),
        eq(dosenYearTable.isDtpr, true),
      ),
    );
  return row?.total ?? 0;
}

async function countVerifiedTridharma(prodiId: string, kind: 'penelitian' | 'pkm'): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(tridharmaTable)
    .where(
      and(
        eq(tridharmaTable.prodiId, prodiId),
        eq(tridharmaTable.kind, kind),
        eq(tridharmaTable.status, 'verified'),
        isNull(tridharmaTable.deletedAt),
      ),
    );
  return row?.total ?? 0;
}

async function countVerifiedPublikasi(prodiId: string, yearIds: string[]): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(publikasiTable)
    .where(
      and(
        eq(publikasiTable.prodiId, prodiId),
        inArray(publikasiTable.academicYearId, yearIds),
        eq(publikasiTable.status, 'verified'),
        isNull(publikasiTable.deletedAt),
      ),
    );
  return row?.total ?? 0;
}

async function averageEwmpTotal(prodiId: string, academicYearId: string): Promise<number | null> {
  const rows = await db
    .select()
    .from(ewmpTable)
    .where(
      and(
        eq(ewmpTable.prodiId, prodiId),
        eq(ewmpTable.academicYearId, academicYearId),
        eq(ewmpTable.status, 'verified'),
        isNull(ewmpTable.deletedAt),
      ),
    );

  const totals = rows.map((row) => computeEwmpTotal(row)).filter((total): total is number => total !== null);
  if (totals.length === 0) return null;
  return totals.reduce((sum, total) => sum + total, 0) / totals.length;
}

async function countVerifiedTataKelola(prodiId: string, periodId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(tataKelolaTable)
    .where(
      and(
        eq(tataKelolaTable.prodiId, prodiId),
        eq(tataKelolaTable.periodId, periodId),
        eq(tataKelolaTable.status, 'verified'),
        isNull(tataKelolaTable.deletedAt),
      ),
    );
  return row?.total ?? 0;
}

async function countVerifiedPrasaranaPendidikan(prodiId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(prasaranaTable)
    .where(
      and(
        eq(prasaranaTable.prodiId, prodiId),
        eq(prasaranaTable.usePendidikan, true),
        eq(prasaranaTable.status, 'verified'),
        isNull(prasaranaTable.deletedAt),
      ),
    );
  return row?.total ?? 0;
}

/**
 * Loads verified LKPS quantitative metrics, table completeness, and configured weights from
 * `prodi_setting` (`accreditation_scoring_weights`) and computes the internal 6-criterion
 * accreditation score (PRD §11 + D-20). Requires `dashboard.full`; returns `null` when no active
 * period exists.
 */
export async function getAccreditationScoreQuery(): Promise<AccreditationScoreResult | null> {
  await requireCapability('dashboard.full');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  const yearIds = [period.ts2.id, period.ts1.id, period.ts.id];

  const [
    tableStatuses,
    jumlahDtpr,
    mhsAtTs,
    ewmpAvg,
    penelitianCount,
    publikasiCount,
    pkmCount,
    lulusanByYear,
    verifiedTataKelolaCount,
    verifiedPrasaranaPendidikanCount,
    savedWeights,
    savedEwmpRange,
  ] = await Promise.all([
    computeAllTableStatuses(db, { prodiId, period }),
    countDtpr(prodiId, period.ts.id),
    loadVerifiedMhsData(db, prodiId, [period.ts.id]),
    averageEwmpTotal(prodiId, period.ts.id),
    countVerifiedTridharma(prodiId, 'penelitian'),
    countVerifiedPublikasi(prodiId, yearIds),
    countVerifiedTridharma(prodiId, 'pkm'),
    loadVerifiedLulusan(db, prodiId, yearIds),
    countVerifiedTataKelola(prodiId, period.id),
    countVerifiedPrasaranaPendidikan(prodiId),
    loadProdiSetting<ScoringWeights>(prodiId, 'accreditation_scoring_weights'),
    loadProdiSetting<EwmpSksRange>(prodiId, 'ewmp_sks_range'),
  ]);

  const parsedWeights = savedWeights ? scoringWeightsSchema.safeParse(savedWeights) : null;
  const weights = parsedWeights?.success ? parsedWeights.data : defaultScoringWeights;
  const usingDefaultWeights = !(parsedWeights?.success ?? false);

  const completeness = {} as Record<CriterionNumber, CriterionCompletenessInput>;
  for (const criterion of [1, 2, 3, 4, 5, 6] as const) {
    const codes = lkpsTableRegistry.filter((def) => def.criterion === criterion).map((def) => def.code);
    const complete = codes.filter((code) => tableStatuses[code]?.status === 'complete').length;
    completeness[criterion] = { complete, total: codes.length };
  }

  const mhs = mhsAtTs[period.ts.id];
  const lulusanRows = yearIds
    .map((yearId) => lulusanByYear[yearId])
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const masaTunggu = weightedAverage(
    lulusanRows.map((row) => ({ value: row.rataTungguBulan, weight: row.jumlahTerlacak })),
  );
  const totalTerlacak = lulusanRows.reduce((sum, row) => sum + row.jumlahTerlacak, 0);
  const totalInfokom = lulusanRows.reduce((sum, row) => sum + row.infokom, 0);

  return computeAccreditationScore({
    weights,
    usingDefaultWeights,
    ewmpRange: savedEwmpRange ?? { min: 12, max: 16 },
    completeness,
    metrics: {
      jumlahDtpr,
      mahasiswaAktif: mhs ? mhs.totalAktif : null,
      ewmpAvg,
      penelitianCount,
      publikasiCount,
      pkmCount,
      masaTungguBulan: masaTunggu.v === null ? null : Number(masaTunggu.v),
      persenInfokom: totalTerlacak === 0 ? null : (totalInfokom / totalTerlacak) * 100,
      verifiedTataKelolaCount,
      verifiedPrasaranaPendidikanCount,
    },
  });
}
