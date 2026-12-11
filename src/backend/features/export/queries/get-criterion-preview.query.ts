import type { TableModel } from '@shared/types/table-model.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { compileCriterion } from '../../../lkps/compilers/compile-criterion';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type CriterionNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type CriterionPreview = {
  criterion: CriterionNumber;
  /** The criterion's compiled tables in instrument order; codes without a compiler are skipped. */
  tables: TableModel[];
  /**
   * Href per issue id (an entry's id), for `OfficialTable`'s issue line. The frontend cannot build
   * these: the table code → work-screen route map lives in `lkpsTableRegistry`, backend code a
   * frontend file may not import, so the server resolves them here.
   */
  issueHrefs: Record<string, string>;
  /** Href per table code for "Ekspor Tabel", resolved from `lkpsTableRegistry`. */
  exportHrefs: Record<string, string>;
};

/**
 * One criterion's official tables for its preview page (FR-12.1), compiled in `preview` mode so
 * `submitted` rows show alongside `verified` ones while footers still count only verified rows.
 *
 * `null` when the prodi has no period at all — there is nothing to compile against, and the
 * screen shows its no-period state rather than six empty tables.
 *
 * Reads live data. FR-12.6 wants a locked period to render from its stored snapshot; snapshots
 * arrive in Phase 17, which changes this query and `loadModelsForExport` together.
 */
export async function getCriterionPreviewQuery(criterion: CriterionNumber): Promise<CriterionPreview | null> {
  await requireCapability('preview.view');

  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  const tables = await compileCriterion(db, criterion, { prodiId, period, mode: 'preview' });

  const issueHrefs: Record<string, string> = {};
  const exportHrefs: Record<string, string> = {};
  for (const table of tables) {
    const def = getTableDefinition(table.code);
    exportHrefs[table.code] = `/api/export/tabel/${def.slug}`;
    for (const issue of table.issues) {
      // `?entri=<id>` is how every work screen addresses one entry's sheet.
      issueHrefs[issue.id] = `${def.route}?entri=${issue.id}`;
    }
  }

  return { criterion, tables, issueHrefs, exportHrefs };
}
