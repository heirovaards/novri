import type { ResolvedPeriod, ResolvedYear } from '@shared/types/period.type';
import type { TableImportYearRange } from './table-import-spec.type';

/**
 * Resolves an Excel academic-year cell against the active LKPS period and the table's allowed range.
 * Accepts both relative labels (`TS`, `TS-1`, `TS-2`, `TS-3`, case-insensitive) and explicit academic
 * year strings (`2025/2026` or `2025-2026`). Returns `null` if unparseable or outside `range`.
 */
export function resolveImportYear(raw: string, period: ResolvedPeriod, range: TableImportYearRange): ResolvedYear | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const allowed: ResolvedYear[] =
    range === 'ts'
      ? [period.ts]
      : range === 'ts2_ts'
        ? [period.ts2, period.ts1, period.ts]
        : [period.ts3, period.ts2, period.ts1, period.ts];

  const compact = trimmed.toUpperCase().replace(/\s+/g, '');
  const byRelative = allowed.find((year) => year.label === compact);
  if (byRelative) return byRelative;

  const explicitMatch = /^(\d{4})\s*[/\-]\s*(\d{4})$/.exec(trimmed);
  if (explicitMatch) {
    const startYear = Number(explicitMatch[1]);
    const endYear = Number(explicitMatch[2]);
    if (endYear !== startYear + 1) return null;
    return allowed.find((year) => year.startYear === startYear) ?? null;
  }

  return null;
}
