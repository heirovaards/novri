import { describe, expect, it } from 'vitest';
import type { Cell } from '@shared/types/table-model.type';
import { resolveEvidenceCell, type EvidenceZipEntry } from './resolve-evidence-cell';

describe('resolveEvidenceCell', () => {
  const singleFileCell: Cell = {
    v: 'SK Penelitian.pdf',
    kind: 'evidence',
    evidence: [{ fileId: 'file-1', name: 'SK Penelitian.pdf' }],
  };

  const multiFileCell: Cell = {
    v: 'SK:1/2?.pdf\nLaporan*.pdf',
    kind: 'evidence',
    evidence: [
      { fileId: 'file-a', name: 'SK:1/2?.pdf' },
      { fileId: 'file-b', name: 'Laporan*.pdf' },
    ],
  };

  it('returns blank text for an empty evidence cell', () => {
    expect(resolveEvidenceCell({ v: null, kind: 'evidence' }, 'url', { tableCode: '3.A.2', rowIndex: 1 })).toEqual({ text: '' });
  });

  it('resolves URL mode with PUBLIC_BASE_URL and single hyperlink on the first file', () => {
    expect(
      resolveEvidenceCell(singleFileCell, 'url', {
        tableCode: '3.A.2',
        rowIndex: 1,
        baseUrl: 'https://lkps.atmajaya.ac.id/',
      }),
    ).toEqual({
      text: 'SK Penelitian.pdf',
      hyperlink: 'https://lkps.atmajaya.ac.id/api/files/file-1',
    });

    expect(
      resolveEvidenceCell(multiFileCell, 'url', {
        tableCode: '3.A.2',
        rowIndex: 2,
        baseUrl: 'http://localhost:3000',
      }),
    ).toEqual({
      text: 'SK:1/2?.pdf\nLaporan*.pdf',
      hyperlink: 'http://localhost:3000/api/files/file-a',
    });
  });

  it('resolves ZIP mode with sanitized relative paths and notifies onZipEntry for every file', () => {
    const collected: EvidenceZipEntry[] = [];
    const result = resolveEvidenceCell(multiFileCell, 'zip', {
      tableCode: '3.A.2',
      rowIndex: 3,
      onZipEntry: (entry) => collected.push(entry),
    });

    expect(result).toEqual({
      text: 'bukti/3.A.2/3-SK_1_2_.pdf\nbukti/3.A.2/3-Laporan_.pdf',
      hyperlink: 'bukti/3.A.2/3-SK_1_2_.pdf',
    });
    expect(collected).toEqual([
      { fileId: 'file-a', originalName: 'SK:1/2?.pdf', zipPath: 'bukti/3.A.2/3-SK_1_2_.pdf' },
      { fileId: 'file-b', originalName: 'Laporan*.pdf', zipPath: 'bukti/3.A.2/3-Laporan_.pdf' },
    ]);
  });

  it('deduplicates colliding sanitized names within the same row and supports zipFolder override', () => {
    const collected: EvidenceZipEntry[] = [];
    const cell: Cell = {
      v: 'doc.pdf\ndoc.pdf',
      kind: 'evidence',
      evidence: [
        { fileId: 'f1', name: 'doc.pdf' },
        { fileId: 'f2', name: 'doc.pdf' },
      ],
    };

    const result = resolveEvidenceCell(cell, 'zip', {
      tableCode: 'Identitas',
      rowIndex: 1,
      zipFolder: 'bukti/lampiran',
      onZipEntry: (entry) => collected.push(entry),
    });

    expect(result).toEqual({
      text: 'bukti/lampiran/doc.pdf\nbukti/lampiran/doc-2.pdf',
      hyperlink: 'bukti/lampiran/doc.pdf',
    });
    expect(collected.map((entry) => entry.zipPath)).toEqual(['bukti/lampiran/doc.pdf', 'bukti/lampiran/doc-2.pdf']);
  });
});
