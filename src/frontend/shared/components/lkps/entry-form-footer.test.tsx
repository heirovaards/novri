import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { EntryFormFooter } from './entry-form-footer.component';

/**
 * Static markup rather than a DOM harness: the footer is a pure function of its props, and
 * `@testing-library/react` plus `jsdom` would be new dependencies (CLAUDE.md §10).
 */
function buttonLabels(markup: string): string[] {
  return [...markup.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map((match) =>
    (match[1] ?? '')
      .replace(/<[^>]*>/g, '')
      // React escapes the ampersand in "Simpan & Verifikasi".
      .replace(/&amp;/g, '&')
      .trim(),
  );
}

const handlers = { onCancel: () => {}, onSaveDraft: () => {}, onSubmit: () => {} };

describe('EntryFormFooter', () => {
  it('offers Batal, Simpan Draf and Ajukan on a new entry', () => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} />));
    expect(labels).toEqual(['Batal', 'Simpan Draf', 'Ajukan']);
  });

  it.each(['draft', 'returned'] as const)('offers Simpan Draf on a %s entry', (status) => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status={status} />));
    expect(labels).toContain('Simpan Draf');
    expect(labels).toContain('Ajukan');
  });

  it.each(['submitted', 'verified'] as const)('drops Simpan Draf and reads "Simpan & Ajukan Ulang" on a %s entry', (status) => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status={status} />));
    expect(labels).toEqual(['Batal', 'Simpan & Ajukan Ulang']);
  });

  it('reads "Simpan & Verifikasi" for Kaprodi, whose submit lands on verified', () => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status="draft" isKaprodi />));
    expect(labels).toEqual(['Batal', 'Simpan Draf', 'Simpan & Verifikasi']);
  });

  it('keeps the Kaprodi label and still drops Simpan Draf on a verified entry', () => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status="verified" isKaprodi />));
    expect(labels).toEqual(['Batal', 'Simpan & Verifikasi']);
  });

  it('leaves only Tutup when read-only', () => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status="draft" readOnly onHistory={() => {}} />));
    expect(labels).toEqual(['Riwayat', 'Tutup']);
  });

  it('shows Riwayat only for an entry that has history', () => {
    const withoutHistory = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status="draft" />));
    const withHistory = buttonLabels(renderToStaticMarkup(<EntryFormFooter {...handlers} status="draft" onHistory={() => {}} />));
    expect(withoutHistory).not.toContain('Riwayat');
    expect(withHistory[0]).toBe('Riwayat');
  });

  it('keeps the label and disables the buttons while an action runs', () => {
    const markup = renderToStaticMarkup(<EntryFormFooter {...handlers} status="draft" isSubmitting />);
    expect(buttonLabels(markup)).toEqual(['Batal', 'Simpan Draf', 'Ajukan']);
    expect([...markup.matchAll(/<button[^>]*disabled[^>]*>/g)]).toHaveLength(3);
    expect(markup).toContain('animate-spin');
  });

  it('hides a control whose handler is not given', () => {
    const labels = buttonLabels(renderToStaticMarkup(<EntryFormFooter onCancel={() => {}} status="draft" />));
    expect(labels).toEqual(['Batal']);
  });
});
