import type { CompiledTableCore, TableModel } from '@shared/types/table-model.type';
import type { TableStatus } from '@shared/types/table-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { compileIdentitas } from '../../../lkps/compilers/compile-identitas';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getIdentitasStatusQuery } from '../../identitas/queries/get-identitas-status.query';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadLatestSnapshot } from '../lib/load-latest-snapshot';

/**
 * The three Identitas sheets as `OfficialTable` models, for the Pratinjau dialog on
 * `/identitas/pengusul` and the export centre.
 *
 * When the active period is locked, reads both sheets and statuses from the latest
 * `period_snapshot` so post-lock master-data edits never alter locked previews (FR-12.6, FR-15.4),
 * falling back to live compilation only if no snapshot exists.
 *
 * Returns an empty list when the prodi has no period: there is nothing to compile against.
 */
export async function getIdentitasPreviewQuery(): Promise<TableModel[]> {
  await requireCapability('preview.view');

  const period = await getActivePeriodQuery();
  if (!period) return [];

  if (period.status === 'locked') {
    const snapshot = await loadLatestSnapshot(db, period.id);
    if (snapshot) {
      const { identitas, identitasStatus } = snapshot.compiled;
      const statusOf = (key: 'pengusul' | 'daftar_ps' | 'tim_penyusun'): TableStatus =>
        identitasStatus.parts.find((part) => part.key === key)?.status ?? 'not_started';

      return [
        toTableModel(identitas.pengusul, statusOf('pengusul')),
        toTableModel(identitas.daftarPs, statusOf('daftar_ps')),
        toTableModel(identitas.timPenyusun, statusOf('tim_penyusun')),
      ];
    }
  }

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
