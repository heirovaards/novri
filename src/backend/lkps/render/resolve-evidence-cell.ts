import type { Cell } from '@shared/types/table-model.type';

export type EvidenceMode = 'url' | 'zip';

export type EvidenceZipEntry = {
  fileId: string;
  originalName: string;
  zipPath: string;
};

export type ResolveEvidenceContext = {
  tableCode: string;
  rowIndex: number;
  baseUrl?: string;
  /** Override folder inside the ZIP (e.g. `bukti/lampiran` for period attachments). */
  zipFolder?: string;
  onZipEntry?: (entry: EvidenceZipEntry) => void;
};

export type ResolvedEvidenceCell = {
  text: string;
  hyperlink?: string;
};

/**
 * Replace characters that Windows, macOS or ZIP viewers reject in path segments so exported ZIP
 * entries extract cleanly everywhere.
 */
function sanitizeSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

function deduplicateZipPath(candidate: string, seen: Set<string>): string {
  if (!seen.has(candidate)) {
    seen.add(candidate);
    return candidate;
  }

  const slashIdx = candidate.lastIndexOf('/');
  const dir = slashIdx >= 0 ? candidate.slice(0, slashIdx + 1) : '';
  const filename = slashIdx >= 0 ? candidate.slice(slashIdx + 1) : candidate;
  const dotIdx = filename.lastIndexOf('.');
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';

  let counter = 2;
  while (true) {
    const next = `${dir}${stem}-${counter}${ext}`;
    if (!seen.has(next)) {
      seen.add(next);
      return next;
    }
    counter += 1;
  }
}

/**
 * Resolves an `evidence` cell for Excel export (TRD §18, FR-13 AC7).
 *
 * - `url` mode: display text is each file name (one per line); the first file carries the download
 *   hyperlink `${PUBLIC_BASE_URL}/api/files/{fileId}`.
 * - `zip` mode: display text is each relative path `bukti/<code>/<row>-<safe-name>` (or
 *   `<zipFolder>/<safe-name>` for period attachments), one per line; the first carries the
 *   relative hyperlink and every file is emitted to `ctx.onZipEntry` so the ZIP builder includes
 *   the exact paths written into the workbook.
 */
export function resolveEvidenceCell(cell: Cell, mode: EvidenceMode, ctx: ResolveEvidenceContext): ResolvedEvidenceCell {
  const files = cell.evidence ?? [];
  if (files.length === 0) {
    if (cell.v === null || typeof cell.v === 'undefined' || cell.v === '') return { text: '' };
    return { text: String(cell.v) };
  }

  if (mode === 'url') {
    const base = (ctx.baseUrl ?? process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
    const text = files.map((file) => file.name).join('\n');
    const hyperlink = `${base}/api/files/${files[0]!.fileId}`;
    return { text, hyperlink };
  }

  const safeTable = sanitizeSegment(ctx.tableCode, 'tabel');
  const seenInCell = new Set<string>();
  const zipPaths: string[] = [];

  for (const file of files) {
    const safeName = sanitizeSegment(file.name, 'berkas');
    const rawPath = ctx.zipFolder ? `${ctx.zipFolder.replace(/\/+$/, '')}/${safeName}` : `bukti/${safeTable}/${ctx.rowIndex}-${safeName}`;
    const zipPath = deduplicateZipPath(rawPath, seenInCell);
    zipPaths.push(zipPath);
    ctx.onZipEntry?.({ fileId: file.fileId, originalName: file.name, zipPath });
  }

  return {
    text: zipPaths.join('\n'),
    hyperlink: zipPaths[0],
  };
}
