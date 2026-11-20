import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TableModel } from '@shared/types/table-model.type';
import { OfficialTable } from './official-table.component';

/**
 * Static markup rather than a DOM harness: the table is a pure function of its props, and
 * `@testing-library/react` plus `jsdom` would be new dependencies (CLAUDE.md §10).
 */
function render(model: TableModel): string {
  return renderToStaticMarkup(<OfficialTable model={model} issueHrefs={{ 'entry-2': '/kriteria-3/penelitian?entri=entry-2' }} />);
}

/** One model carrying everything DESIGN §7.6 asks the renderer to do. */
function buildModel(overrides: Partial<TableModel> = {}): TableModel {
  return {
    code: '3.A.2',
    title: 'Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian',
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Judul Penelitian', rowSpan: 2 },
        { label: 'Sumber Pembiayaan', colSpan: 2 },
        { label: 'Link Bukti', rowSpan: 2 },
      ],
      [{ label: 'Dana (Rp juta)' }, { label: 'Keterlibatan Mahasiswa (%)' }],
    ],
    columnCount: 5,
    rows: [
      { variant: 'group', cells: [{ v: 'a) Penelitian dengan dana dalam negeri', colSpan: 5 }] },
      {
        variant: 'data',
        entry: { entityType: 'tridharma', id: 'entry-1', status: 'verified' },
        cells: [
          { v: 1, kind: 'int' },
          { v: 'Sistem Informasi LKPS' },
          { v: 40_000_000, kind: 'money_juta' },
          { v: 25, kind: 'percent' },
          { v: null, kind: 'evidence', evidence: [{ fileId: 'file-1', name: 'laporan-penelitian.pdf' }] },
        ],
      },
      {
        variant: 'data',
        entry: { entityType: 'tridharma', id: 'entry-2', status: 'submitted' },
        cells: [
          { v: 2, kind: 'int' },
          { v: '[Judul Penelitian 2]' },
          { v: 12_500_000, kind: 'money_juta' },
          { v: null, kind: 'percent' },
          { v: null, kind: 'evidence' },
        ],
      },
      { variant: 'subheader', cells: [{ v: 'b) Penelitian dengan dana luar negeri', colSpan: 5 }] },
      {
        variant: 'derived',
        cells: [{ v: null }, { v: 'Rata-rata' }, { v: 26_250_000, kind: 'money_juta' }, { v: 12.5, kind: 'percent' }, { v: null }],
      },
    ],
    footer: [{ label: 'JUMLAH', labelColSpan: 2, cells: [{ v: 52_500_000, kind: 'money_juta' }, { v: null }, { v: null }] }],
    notes: ['1) Diisi dengan nama penelitian yang relevan.'],
    isNihil: false,
    status: 'incomplete',
    stats: { verified: 1, submitted: 1, draftOrReturned: 0, missingEvidence: 1, errors: 1, warnings: 0 },
    issues: [
      { entityType: 'tridharma', id: 'entry-2', label: '[Judul Penelitian 2]', problem: 'Link Bukti wajib diunggah sebelum diajukan.' },
    ],
    ...overrides,
  };
}

describe('OfficialTable', () => {
  it('renders the header spans and the instrument title as a visually hidden caption', () => {
    const markup = render(buildModel());
    expect(markup).toContain('<caption class="sr-only">Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian</caption>');
    // React's server renderer keeps the JSX casing of these attributes; HTML attribute names are
    // case-insensitive, so the assertions are too.
    expect(markup).toMatch(/<th[^>]*rowspan="2"[^>]*>No\.<\/th>/i);
    expect(markup).toMatch(/<th[^>]*colspan="2"[^>]*>Sumber Pembiayaan<\/th>/i);
    expect([...markup.matchAll(/scope="col"/g)]).toHaveLength(6);
  });

  it('prints the column-number row once per column, hidden from assistive tech', () => {
    const markup = render(buildModel());
    expect(markup).toContain('aria-hidden="true"');
    for (const number of [1, 2, 3, 4, 5]) expect(markup).toContain(`(${number})`);
    expect(markup).not.toContain('(6)');
    expect(markup).toContain('text-[11px]');
  });

  it('makes the overflow container keyboard-scrollable with an accessible name', () => {
    const markup = render(buildModel());
    expect(markup).toMatch(/<div role="region" aria-label="Tabel 3\.A\.2[^"]*" tabindex="0"/);
    expect(markup).toContain('overflow-x-auto');
  });

  it('keeps the first column sticky but never a cell that spans the whole table', () => {
    const markup = render(buildModel());
    expect(markup).toContain('sticky left-0');
    expect(markup).not.toMatch(/<th[^>]*colspan="5"[^>]*sticky/i);
  });

  it('divides a money_juta cell by a million and formats it with two decimals', () => {
    const markup = render(buildModel());
    expect(markup).toContain('40,00');
    expect(markup).toContain('12,50');
    expect(markup).toContain('52,50');
    expect(markup).not.toContain('40000000');
  });

  it('formats a percent with one decimal, right-aligns numbers and renders a null value as an em dash', () => {
    const markup = render(buildModel());
    expect(markup).toContain('25,0');
    expect(markup).toContain('12,5');
    expect(markup).toContain('text-right tabular-nums');
    expect(markup).toContain('—');
  });

  it('renders a group row bold without numbers and a subheader row on the table-head fill', () => {
    const markup = render(buildModel());
    expect(markup).toMatch(
      /<tr class="font-semibold"><th scope="rowgroup" colspan="5"[^>]*>a\) Penelitian dengan dana dalam negeri<\/th>/i,
    );
    expect(markup).toMatch(
      /<th scope="rowgroup" colspan="5" class="[^"]*bg-table-head[^"]*">b\) Penelitian dengan dana luar negeri<\/th>/i,
    );
  });

  it('renders a derived row on the aggregate fill', () => {
    const markup = render(buildModel());
    expect(markup).toMatch(/<tr class="font-semibold">(?:(?!<\/tr>).)*bg-table-agg(?:(?!<\/tr>).)*Rata-rata/s);
  });

  it('puts the footer label right-aligned across its labelColSpan, bold and on the aggregate fill', () => {
    const markup = render(buildModel());
    expect(markup).toMatch(
      /<tfoot><tr class="font-semibold"><th scope="row" colspan="2" class="[^"]*bg-table-agg[^"]*text-right[^"]*">JUMLAH<\/th>/i,
    );
  });

  it('marks an unverified row italic and muted with a dashed brand edge and a Diajukan badge', () => {
    const markup = render(buildModel());
    expect(markup).toContain('italic text-muted-foreground');
    expect(markup).toContain('border-l-brand-500');
    expect(markup).toContain('[border-left-style:dashed]');
    expect(markup).toContain('Diajukan');
    // The verified row carries no badge.
    expect([...markup.matchAll(/Diajukan/g)]).toHaveLength(1);
    expect(markup).not.toContain('Terverifikasi');
  });

  it('links each evidence file by name and renders an em dash when a cell has none', () => {
    const markup = render(buildModel());
    expect(markup).toContain('<a href="/api/files/file-1" target="_blank" rel="noreferrer"');
    expect(markup).toContain('laporan-penelitian.pdf');
  });

  it('lists several evidence files one per line', () => {
    const model = buildModel();
    const row = model.rows[1];
    if (!row) throw new Error('fixture row missing');
    row.cells[4] = {
      v: null,
      kind: 'evidence',
      evidence: [
        { fileId: 'file-1', name: 'laporan-penelitian.pdf' },
        { fileId: 'file-2', name: 'kontrak-hibah.pdf' },
      ],
    };
    const markup = render(model);
    expect(markup).toContain('flex flex-col gap-0.5');
    expect(markup).toContain('/api/files/file-2');
  });

  it('shows the issue line in danger text with the entry names linked to their entries', () => {
    const markup = render(buildModel());
    expect(markup).toContain('text-danger');
    expect(markup).toContain('Link Bukti wajib diunggah sebelum diajukan. (1 entri)');
    expect(markup).toContain('<a href="/kriteria-3/penelitian?entri=entry-2"');
    expect(markup).not.toContain('<a href="/kriteria-3/penelitian?entri=entry-1"');
  });

  it('omits the issue line when the caller renders it', () => {
    const markup = renderToStaticMarkup(<OfficialTable model={buildModel()} showIssues={false} />);
    expect(markup).not.toContain('Link Bukti wajib diunggah sebelum diajukan. (1 entri)');
  });

  it('prints the notes under the table, one per line, in muted body-sm', () => {
    const markup = render(buildModel());
    expect(markup).toContain('<p>1) Diisi dengan nama penelitian yang relevan.</p>');
    expect(markup).toContain('text-[13px] leading-[19px] text-muted-foreground');
  });

  it('replaces the body of a Nihil table with one centred row and prints its note below', () => {
    const markup = render(
      buildModel({
        isNihil: true,
        nihilNote: 'Tidak ada penelitian pada TS-2 sampai TS.',
        rows: [],
        issues: [],
        status: 'complete',
      }),
    );
    expect(markup).toMatch(/<td colspan="5" class="[^"]*text-center[^"]*">Tidak ada data<\/td>/i);
    expect(markup).toContain('<p>Tidak ada penelitian pada TS-2 sampai TS.</p>');
    // The header, footer and notes survive: the instrument still prints the table.
    expect(markup).toContain('JUMLAH');
    expect(markup).toContain('1) Diisi dengan nama penelitian yang relevan.');
  });

  it('renders a preamble as a label/value list above the table', () => {
    const markup = render(buildModel({ preamble: [{ label: 'Nama Program Studi', cell: { v: 'Sistem Informasi' } }] }));
    expect(markup).toContain('<dt class="font-semibold">Nama Program Studi</dt>');
    expect(markup).toContain('Sistem Informasi</dd>');
  });

  it('renders a header-less block without a header or a column-number row', () => {
    // The Tim Penyusun sheet is a signature block, not a table with column headings.
    const markup = render(
      buildModel({
        code: 'Identitas Tim Penyusun',
        title: 'Identitas Tim Penyusun',
        header: [],
        columnCount: 2,
        rows: [
          { variant: 'group', cells: [{ v: 'Nama', bold: true }, { v: '[Nama Dosen 1]' }] },
          {
            variant: 'data',
            entry: { entityType: 'tim_penyusun', id: 'entry-3', status: 'verified' },
            cells: [{ v: 'Tanda Tangan' }, { v: '' }],
          },
        ],
        footer: [],
        notes: [],
        issues: [],
      }),
    );
    expect(markup).not.toContain('<thead>');
    expect(markup).not.toContain('(1)');
    expect(markup).toContain('[Nama Dosen 1]');
  });

  it('badges a block-shaped entry once but marks every row of it', () => {
    // Tim Penyusun prints one member as five consecutive rows sharing one entry.
    const entry = { entityType: 'tim_penyusun', id: 'entry-4', status: 'submitted' } as const;
    const markup = render(
      buildModel({
        header: [],
        columnCount: 2,
        rows: [
          { variant: 'data', entry, cells: [{ v: 'Nama' }, { v: '[Nama Dosen 1]' }] },
          { variant: 'data', entry, cells: [{ v: 'NIDN' }, { v: '[NIDN 1]' }] },
          { variant: 'data', entry, cells: [{ v: 'Tanda Tangan' }, { v: '' }] },
        ],
        footer: [],
        notes: [],
        issues: [],
      }),
    );
    expect([...markup.matchAll(/Diajukan/g)]).toHaveLength(1);
    expect([...markup.matchAll(/border-l-brand-500/g)]).toHaveLength(3);
    expect([...markup.matchAll(/italic text-muted-foreground/g)]).toHaveLength(3);
  });

  it('leaves an empty-string cell blank instead of printing an em dash', () => {
    // "Tanda Tangan" is blank on purpose: a dash cannot be signed over.
    const markup = render(
      buildModel({
        header: [],
        columnCount: 2,
        rows: [{ variant: 'data', cells: [{ v: 'Tanda Tangan' }, { v: '' }] }],
        footer: [],
        notes: [],
        issues: [],
      }),
    );
    expect(markup).toMatch(/Tanda Tangan<\/td><td class="[^"]*"><\/td>/);
    expect(markup).not.toContain('—');
  });

  it('spans a footer label across six of seven columns and keeps the single cell after it', () => {
    const markup = render(
      buildModel({
        columnCount: 7,
        footer: [{ label: 'JUMLAH', labelColSpan: 6, cells: [{ v: 1240, kind: 'int' }] }],
      }),
    );
    expect(markup).toMatch(/<th scope="row" colspan="6"[^>]*>JUMLAH<\/th><td class="[^"]*text-right[^"]*">1\.240<\/td>/i);
  });

  it('centres a check cell on a tick', () => {
    const markup = render(buildModel({ rows: [{ variant: 'data', cells: [{ v: true as unknown as number, kind: 'check' }] }] }));
    expect(markup).toContain('√');
    expect(markup).toContain('text-center');
  });
});
