import { appRoutes } from '@shared/constants/app-routes';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { computeAllTableStatuses } from '../../../lkps/workflow/compute-all-table-statuses';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadAllEntryResults } from '../../../lkps/workflow/load-all-entry-results';
import type { TableRuleResult } from '../../../lkps/validation/run-table-rules';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type DashboardKpiKey = 'tabel_lengkap' | 'menunggu_verifikasi' | 'dikembalikan' | 'bukti_belum_ada' | 'peringatan_validasi';

export type DashboardKpi = {
  key: DashboardKpiKey;
  label: string;
  value: string;
  tone: 'success' | 'info' | 'danger' | 'warning';
  /** `null` when there is nothing to route to: every table already complete (Tabel Lengkap), or
   * the row-level count (Dikembalikan/Bukti Belum Ada/Peringatan Validasi) is 0. Menunggu
   * Verifikasi always links to `/verifikasi`, empty queue or not. */
  href: string | null;
};

/** The first row's own route via `EntityConfig.routeFor` — works for every entity, Identitas included. */
function firstRowRoute(rows: TableRuleResult[]): string | null {
  const first = rows[0];
  if (!first) return null;
  return getEntityConfig(first.entityType).routeFor(first.row);
}

/**
 * The five KPI boxes of PRD FR-14.1 (DESIGN §7.2/§6.1). `requires dashboard.full` (Kaprodi, Admin
 * Prodi only).
 *
 * "Menunggu Verifikasi" is the only one that actually links to `/verifikasi` — confirmed by
 * reading `list-verification-queue.query.ts`'s own doc comment that the queue is submitted-only,
 * so "Dikembalikan" (and the two validation-count boxes) cannot filter it the way a first glance
 * at the phase file suggests. Those three link to their first affected row's own route instead.
 */
export async function getDashboardKpisQuery(): Promise<DashboardKpi[]> {
  await requireCapability('dashboard.full');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const [statuses, resultsByEntity] = await Promise.all([
    computeAllTableStatuses(db, { prodiId, period }),
    loadAllEntryResults(db, { prodiId, period }),
  ]);

  const allRows = [...resultsByEntity.values()].flat();

  const tabelLengkapCount = Object.values(statuses).filter((result) => result.status === 'complete').length;
  const firstIncomplete = lkpsTableRegistry.find((definition) => statuses[definition.code]?.status !== 'complete');

  const submittedRows = allRows.filter((row) => row.row.status === 'submitted');
  const returnedRows = allRows.filter((row) => row.row.status === 'returned');
  const buktiBelumAdaRows = allRows.filter((row) => row.violations.some((violation) => violation.ruleId === 'V-02'));
  const peringatanRows = allRows.filter(
    (row) => (row.row.status === 'draft' || row.row.status === 'returned') && row.violations.some((violation) => violation.severity === 'warning'),
  );

  return [
    { key: 'tabel_lengkap', label: 'Tabel Lengkap', value: `${tabelLengkapCount} / ${lkpsTableRegistry.length}`, tone: 'success', href: firstIncomplete?.route ?? null },
    { key: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', value: String(submittedRows.length), tone: 'info', href: appRoutes.verifikasi },
    { key: 'dikembalikan', label: 'Dikembalikan', value: String(returnedRows.length), tone: 'danger', href: firstRowRoute(returnedRows) },
    { key: 'bukti_belum_ada', label: 'Bukti Belum Ada', value: String(buktiBelumAdaRows.length), tone: 'danger', href: firstRowRoute(buktiBelumAdaRows) },
    { key: 'peringatan_validasi', label: 'Peringatan Validasi', value: String(peringatanRows.length), tone: 'warning', href: firstRowRoute(peringatanRows) },
  ];
}
