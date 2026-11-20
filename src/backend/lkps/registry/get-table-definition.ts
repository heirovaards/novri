import { DomainError } from '../../shared/domain-error';
import { lkpsTableRegistry } from './lkps-table-registry';
import type { LkpsTableDefinition } from './lkps-table-registry';
import { parseTableCode } from './parse-table-code';

/**
 * Resolves one official table by code or slug — `'3.A.2'` and `'3a2'` both work, so a caller
 * holding a URL segment never has to normalise first. Throws rather than returning undefined:
 * every caller in this codebase has a code it believes in, so an unknown one is a bug, not a
 * missing row.
 */
export function getTableDefinition(codeOrSlug: string): LkpsTableDefinition {
  const { code } = parseTableCode(codeOrSlug);
  const definition = lkpsTableRegistry.find((entry) => entry.code === code);
  if (!definition) throw new DomainError('NOT_FOUND', `Tabel ${code} tidak terdaftar.`);
  return definition;
}
