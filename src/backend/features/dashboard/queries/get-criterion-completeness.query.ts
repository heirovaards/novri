import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { computeAllTableStatuses } from '../../../lkps/workflow/compute-all-table-statuses';
import { getIdentitasStatusQuery } from '../../identitas/queries/get-identitas-status.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type CompletenessRow = { key: 'identitas' | 1 | 2 | 3 | 4 | 5 | 6; label: string; complete: number; total: number; percent: number; href: string };

/** Same labels `nav-items.ts` uses for the sidebar — duplicated, not imported, since that file is frontend-only (CLAUDE.md §4's import table). */
const CRITERION_LABELS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: '1. Budaya Mutu',
  2: '2. Relevansi Pendidikan',
  3: '3. Relevansi Penelitian',
  4: '4. Relevansi PkM',
  5: '5. Akuntabilitas',
  6: '6. Diferensiasi Misi',
};

function percentOf(complete: number, total: number): number {
  return total === 0 ? 0 : Math.round((complete / total) * 100);
}

/**
 * "Kelengkapan per Kriteria" (PRD FR-14.1, DESIGN §7.2): Identitas plus the six criteria, tables
 * complete / total, a percentage for the progress bar, and a link to the criterion's Pratinjau
 * (Identitas links to its own screen — it has no Pratinjau route of its own, just an inline
 * preview dialog on `/identitas/pengusul`). `requires dashboard.full`.
 */
export async function getCriterionCompletenessQuery(): Promise<CompletenessRow[] | null> {
  await requireCapability('dashboard.full');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  const [identitasStatus, statuses] = await Promise.all([getIdentitasStatusQuery(), computeAllTableStatuses(db, { prodiId, period })]);

  const rows: CompletenessRow[] = [];
  if (identitasStatus) {
    const complete = identitasStatus.parts.filter((part) => part.status === 'complete').length;
    rows.push({ key: 'identitas', label: 'Identitas', complete, total: identitasStatus.parts.length, percent: percentOf(complete, identitasStatus.parts.length), href: '/identitas/pengusul' });
  }

  for (const criterion of [1, 2, 3, 4, 5, 6] as const) {
    const codes = lkpsTableRegistry.filter((definition) => definition.criterion === criterion).map((definition) => definition.code);
    const complete = codes.filter((code) => statuses[code]?.status === 'complete').length;
    rows.push({ key: criterion, label: CRITERION_LABELS[criterion], complete, total: codes.length, percent: percentOf(complete, codes.length), href: `/kriteria-${criterion}/pratinjau` });
  }

  return rows;
}
