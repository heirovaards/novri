export type BuildExportFilenameInput = {
  prodi: string;
  tsLabel: string;
  scope: string;
  date?: Date | string;
  ext: 'xlsx' | 'zip';
};

function sanitizeFilenamePart(value: string): string {
  return value
    .replaceAll('/', '-')
    .replace(/[<>:"\\|?*\x00-\x1f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatWibDate(date: Date | string): string {
  if (typeof date === 'string') return sanitizeFilenamePart(date);
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

/**
 * Builds the standard export filename per PRD FR-13 AC8 and TRD §18:
 * `LKPS - Sistem Informasi - TS 2025-2026 - <Scope> - YYYY-MM-DD.<ext>`.
 */
export function buildExportFilename(input: BuildExportFilenameInput): string {
  const prodi = sanitizeFilenamePart(input.prodi);
  const rawTs = sanitizeFilenamePart(input.tsLabel);
  const tsSegment = /^TS\b/i.test(rawTs) ? rawTs : `TS ${rawTs}`;
  const scope = sanitizeFilenamePart(input.scope);
  const datePart = formatWibDate(input.date ?? new Date());

  return `LKPS - ${prodi} - ${tsSegment} - ${scope} - ${datePart}.${input.ext}`;
}
