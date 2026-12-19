import { describe, expect, it } from 'vitest';
import { buildExportFilename } from './build-export-filename';

describe('buildExportFilename', () => {
  it('formats standard LKPS filename per FR-13 AC8', () => {
    expect(
      buildExportFilename({
        prodi: 'Sistem Informasi',
        tsLabel: '2025/2026',
        scope: 'Lengkap',
        date: '2026-12-11',
        ext: 'xlsx',
      }),
    ).toBe('LKPS - Sistem Informasi - TS 2025-2026 - Lengkap - 2026-12-11.xlsx');
  });

  it('does not double-prefix TS when tsLabel already starts with TS', () => {
    expect(
      buildExportFilename({
        prodi: 'Sistem Informasi',
        tsLabel: 'TS 2025/2026',
        scope: 'Tabel 3.A.2',
        date: '2026-12-11',
        ext: 'xlsx',
      }),
    ).toBe('LKPS - Sistem Informasi - TS 2025-2026 - Tabel 3.A.2 - 2026-12-11.xlsx');
  });

  it('replaces path-unsafe characters and formats Date values in WIB', () => {
    // 2026-12-11T18:30:00Z is 2026-12-12 01:30 WIB
    const utcEvening = new Date('2026-12-11T18:30:00Z');
    expect(
      buildExportFilename({
        prodi: 'Sistem/Informasi: S1',
        tsLabel: '2025/2026',
        scope: 'Kriteria 1*?',
        date: utcEvening,
        ext: 'zip',
      }),
    ).toBe('LKPS - Sistem-Informasi- S1 - TS 2025-2026 - Kriteria 1-- - 2026-12-12.zip');
  });
});
