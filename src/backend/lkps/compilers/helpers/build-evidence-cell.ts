import type { Cell } from '@shared/types/table-model.type';

/**
 * A Link Bukti cell. An entry with no file renders "—" rather than an empty cell, and the files
 * are carried as ids and names so the preview can link them and the export can resolve them to
 * either a URL or a path inside the evidence ZIP.
 */
export function buildEvidenceCell(files: { fileId: string; name: string }[]): Cell {
  if (files.length === 0) return { v: null, kind: 'evidence', align: 'left' };
  return { v: files.map((file) => file.name).join('\n'), kind: 'evidence', align: 'left', evidence: files };
}
