import type { EntityType } from '@shared/types/entity-type.type';
import type { TableStatus } from '@shared/types/table-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { runEntryRules } from '../../../lkps/validation/run-entry-rules';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type IdentitasPartKey = 'pengusul' | 'daftar_ps' | 'tim_penyusun';

export type IdentitasStatusPart = {
  key: IdentitasPartKey;
  label: string;
  entityType: EntityType;
  status: TableStatus;
  entryCount: number;
};

export type IdentitasStatusResult = {
  overall: TableStatus;
  parts: IdentitasStatusPart[];
};

/** The three Identitas sheets, in the instrument's order (PRD §8.1–§8.3). */
const identitasParts: { key: IdentitasPartKey; label: string; entityType: EntityType }[] = [
  { key: 'pengusul', label: 'Identitas Pengusul', entityType: 'identitas_pengusul' },
  { key: 'daftar_ps', label: 'Daftar Program Studi di UPPS', entityType: 'upps_program' },
  { key: 'tim_penyusun', label: 'Identitas Tim Penyusun', entityType: 'tim_penyusun' },
];

/**
 * The status badge of the Identitas section (FR-07.4), as PRD §4.6 defines the four values.
 *
 * It is deliberately not `computeTableStatus`: Identitas is not one of the 31 tables, the three
 * entities return `tableCodes: () => []`, and there is no `period_table_flag` row or Nihil state
 * for them. What PRD §4.6 says about an entity's required data still applies — Identitas Pengusul
 * is type S and needs its single record, Daftar PS and Tim Penyusun are type E and need at least
 * one entry each — and once a part is non-empty that requirement is met, exactly as
 * `computeTableStatus` treats E, D and S.
 *
 * `null` when the prodi has no period at all: there is no TS to compute a status against, and the
 * screen shows its no-period state instead of "Belum mulai".
 */
export async function getIdentitasStatusQuery(): Promise<IdentitasStatusResult | null> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();

  const parts: IdentitasStatusPart[] = [];
  for (const part of identitasParts) {
    const rows = await listPeriodEntries(db, { prodiId, period, entityType: part.entityType });
    parts.push({ ...part, entryCount: rows.length, status: await statusOf(rows, prodiId, period, part.entityType) });
  }

  return { overall: combine(parts.map((part) => part.status)), parts };
}

async function statusOf(
  rows: Record<string, unknown>[],
  prodiId: string,
  period: NonNullable<Awaited<ReturnType<typeof getActivePeriodQuery>>>,
  entityType: EntityType,
): Promise<TableStatus> {
  if (rows.length === 0) return 'not_started';

  const statuses = rows.map((row) => String(row.status));
  if (statuses.some((status) => status === 'draft' || status === 'returned')) return 'incomplete';

  // A submitted or verified row that breaks a rule is incomplete, not complete: V-01 and V-02
  // see the stored row, which is how a missing SK attachment keeps Identitas Pengusul off
  // "Lengkap" even after it has been verified. Sequential, like every other rule run — the
  // connection cannot serve concurrent queries.
  for (const row of rows) {
    const violations = await runEntryRules({ tx: db as unknown as Tx, prodiId, period, entityType, row });
    if (violations.some((violation) => violation.severity === 'error')) return 'incomplete';
  }

  return statuses.includes('submitted') ? 'awaiting_verification' : 'complete';
}

/**
 * Identitas shows one badge for three parts, and PRD §4.6 defines the values per table rather
 * than for a group, so the group takes the least finished of them: everything complete is
 * complete, nothing started is "Belum mulai", anything still missing or unfinished reads
 * "Belum lengkap", and only a section waiting purely on the Kaprodi reads "Menunggu verifikasi".
 */
function combine(statuses: TableStatus[]): TableStatus {
  if (statuses.every((status) => status === 'complete')) return 'complete';
  if (statuses.every((status) => status === 'not_started')) return 'not_started';
  if (statuses.some((status) => status === 'not_started' || status === 'incomplete')) return 'incomplete';
  return 'awaiting_verification';
}
