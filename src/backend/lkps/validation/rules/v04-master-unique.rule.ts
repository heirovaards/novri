import type { RuleViolation } from '@shared/types/action-result.type';

/**
 * V-04 (PRD §10): NIDN, NIM, Kode MK, Kode PL, Kode CPL and Nama Mitra must be unique.
 * The caller runs its own existence check (scoped to prodi/parent and excluding the row
 * being updated) and passes the boolean here so this stays independent of any one table's
 * column types; it only owns the violation shape and the exact message template.
 */
export function ruleV04MasterUnique(params: { exists: boolean; field: string; fieldLabel: string; value: string }): RuleViolation | null {
  if (!params.exists) return null;
  return { ruleId: 'V-04', severity: 'error', field: params.field, message: `${params.fieldLabel} ${params.value} sudah digunakan.` };
}
