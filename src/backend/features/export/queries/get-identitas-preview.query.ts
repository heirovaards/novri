import type { CompiledTableCore, TableModel } from '@shared/types/table-model.type';
import type { TableStatus } from '@shared/types/table-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { compileIdentitas } from '../../../lkps/compilers/compile-identitas';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getIdentitasStatusQuery } from '../../identitas/queries/get-identitas-status.query';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

/**
 * The three Identitas sheets as `OfficialTable` models, for the Pratinjau dialog on
 * `/identitas/pengusul` (phase 07 step 9) and, in Phase 16, the export centre.
 *
 * `compileIdentitas` returns `CompiledTableCore`, not `TableModel`: Identitas is not one of the 31
 * official tables, so it has no Nihil state, no per-table stats and no issue collection of its own
 * (`collectTableIssues` works off `lkpsTableRegistry`, which does not list it). This query fills
 * the four missing fields — the status from `getIdentitasStatusQuery`, which is the real status of
 * each part, and the three that do not apply as empty — so the renderer gets a complete model
 * without the shared type having to grow an Identitas-shaped variant.
 *
 * Returns an empty list when the prodi has no period: there is nothing to compile against.
 */
export async function getIdentitasPreviewQuery(): Promise<TableModel[]> {
  await requireCapability('preview.view');

  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const [cores, identitasStatus] = await Promise.all([
    compileIdentitas(db, { prodiId, period, mode: 'preview' }),
    getIdentitasStatusQuery(),
  ]);

  const statusOf = (key: 'pengusul' | 'daftar_ps' | 'tim_penyusun'): TableStatus =>
    identitasStatus?.parts.find((part) => part.key === key)?.status ?? 'not_started';

  return [
    toTableModel(cores.pengusul, statusOf('pengusul')),
    toTableModel(cores.daftarPs, statusOf('daftar_ps')),
    toTableModel(cores.timPenyusun, statusOf('tim_penyusun')),
  ];
}

/**
 * `stats` and `issues` stay empty rather than invented: Identitas has no table-level counts in the
 * instrument, and `OfficialTable` reads neither — it renders the issue line from `issues`, which is
 * genuinely empty here, and never touches `stats`.
 */
function toTableModel(core: CompiledTableCore, status: TableStatus): TableModel {
  return {
    ...core,
    isNihil: false,
    status,
    stats: { verified: 0, submitted: 0, draftOrReturned: 0, missingEvidence: 0, errors: 0, warnings: 0 },
    issues: [],
  };
}
