import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MatrixGrid } from './matrix-grid.component';
import type { MatrixGridColumn, MatrixGridRow } from './matrix-grid.component';

// Static markup rather than a DOM harness, same reasoning as `entry-form-footer.test.tsx`:
// `@testing-library/react` plus `jsdom` would be new dependencies (CLAUDE.md §10). This covers
// the grid's static shape (labels, checked/disabled state); the optimistic toggle and arrow-key
// navigation are exercised by the kriteria-2-kurikulum E2E spec instead.
const rows: MatrixGridRow[] = [
  { id: 'mk-1', label: 'MK01 — Algoritma' },
  { id: 'mk-2', label: 'MK02 — Basis Data', disabled: true },
];
const columns: MatrixGridColumn[] = [
  { id: 'pl-1', label: 'PL1' },
  { id: 'pl-2', label: 'PL2' },
];

const isChecked = (rowId: string, columnId: string) => rowId === 'mk-1' && columnId === 'pl-1';
const cellLabel = (row: MatrixGridRow, column: MatrixGridColumn) => `${row.label} – ${column.label}`;

function render(props: Partial<React.ComponentProps<typeof MatrixGrid>> = {}): string {
  return renderToStaticMarkup(
    <MatrixGrid rowHeader="Mata Kuliah" rows={rows} columns={columns} isChecked={isChecked} onToggle={async () => true} cellLabel={cellLabel} {...props} />,
  );
}

/** Every `<button>` tag (Radix renders the checkbox as one), attribute order ignored. */
function cellTags(markup: string): string[] {
  return [...markup.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
}

function tagFor(markup: string, label: string): string | undefined {
  return cellTags(markup).find((tag) => tag.includes(`aria-label="${label}"`));
}

describe('MatrixGrid', () => {
  it('renders the row header and every row and column label', () => {
    const markup = render();
    expect(markup).toContain('>Mata Kuliah<');
    expect(markup).toContain('MK01 — Algoritma');
    expect(markup).toContain('MK02 — Basis Data');
    expect(markup).toContain('>PL1<');
    expect(markup).toContain('>PL2<');
  });

  it('gives every cell the "<row> – <column>" accessible name', () => {
    const markup = render();
    expect(tagFor(markup, 'MK01 — Algoritma – PL1')).toBeDefined();
    expect(tagFor(markup, 'MK02 — Basis Data – PL2')).toBeDefined();
  });

  it('marks only the mapped cell checked', () => {
    const markup = render();
    expect(tagFor(markup, 'MK01 — Algoritma – PL1')).toContain('data-state="checked"');
    expect(tagFor(markup, 'MK01 — Algoritma – PL2')).toContain('data-state="unchecked"');
    expect(tagFor(markup, 'MK02 — Basis Data – PL1')).toContain('data-state="unchecked"');
  });

  it('disables every cell of a row the caller may not edit', () => {
    const markup = render();
    expect(tagFor(markup, 'MK02 — Basis Data – PL1')).toContain(' disabled=""');
    expect(tagFor(markup, 'MK02 — Basis Data – PL2')).toContain(' disabled=""');
    expect(tagFor(markup, 'MK01 — Algoritma – PL1')).not.toContain(' disabled=""');
  });

  it('disables every cell, including otherwise-editable rows, when read-only', () => {
    const markup = render({ readOnly: true });
    for (const tag of cellTags(markup)) expect(tag).toContain(' disabled=""');
  });
});
