import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RuleViolation } from '@shared/types/action-result.type';
import { ValidationSummary } from './validation-summary.component';

const error: RuleViolation = { ruleId: 'V-01', severity: 'error', message: 'Judul wajib diisi.', field: 'judul' };
const secondError: RuleViolation = { ruleId: 'V-02', severity: 'error', message: 'Link Bukti wajib diunggah sebelum diajukan.' };
const warning: RuleViolation = { ruleId: 'V-06', severity: 'warning', message: 'Total SKS EWMP 18,00 di luar rentang wajar 11,00–16,00.' };
const secondWarning: RuleViolation = { ruleId: 'V-09', severity: 'warning', message: 'Jumlah lulusan melebihi jumlah mahasiswa aktif.' };

function render(props: Partial<React.ComponentProps<typeof ValidationSummary>>): string {
  return renderToStaticMarkup(<ValidationSummary violations={[]} warningNotes={{}} onWarningNoteChange={() => {}} {...props} />);
}

describe('ValidationSummary', () => {
  it('renders nothing when there is nothing to report', () => {
    expect(render({})).toBe('');
  });

  it('counts the errors in its title and lists their messages', () => {
    const markup = render({ violations: [error, secondError] });
    expect(markup).toContain('2 galat harus diperbaiki sebelum diajukan');
    expect(markup).toContain('Judul wajib diisi.');
    expect(markup).toContain('Link Bukti wajib diunggah sebelum diajukan.');
    expect(markup).not.toContain('peringatan memerlukan catatan');
  });

  it('makes an error with a field clickable and leaves one without a field as plain text', () => {
    const markup = render({ violations: [error, secondError], onFocusField: () => {} });
    expect(markup).toMatch(/<button[^>]*>Judul wajib diisi\.<\/button>/);
    expect(markup).not.toMatch(/<button[^>]*>Link Bukti/);
  });

  it('gives every warning its own note textarea, keyed by rule id', () => {
    const markup = render({ violations: [warning, secondWarning], warningNotes: { 'V-06': 'Beban lebih karena tugas tambahan.' } });
    expect(markup).toContain('2 peringatan memerlukan catatan');
    expect(markup).toContain('id="warning-note-V-06"');
    expect(markup).toContain('id="warning-note-V-09"');
    expect(markup).toContain('Beban lebih karena tugas tambahan.');
    expect([...markup.matchAll(/Catatan untuk Kaprodi/g)]).toHaveLength(2);
  });

  it('marks an empty note invalid only once the submit was rejected for it', () => {
    const quiet = render({ violations: [warning] });
    const rejected = render({ violations: [warning], highlightMissingNotes: true });
    expect(quiet).not.toContain('aria-invalid="true"');
    expect(quiet).not.toContain('Catatan minimum 5 karakter.');
    expect(rejected).toContain('aria-invalid="true"');
    expect(rejected).toContain('Catatan minimum 5 karakter.');
  });

  it('leaves a note of at least five characters alone after a rejected submit', () => {
    const markup = render({ violations: [warning], warningNotes: { 'V-06': 'Sudah dijelaskan.' }, highlightMissingNotes: true });
    expect(markup).not.toContain('aria-invalid="true"');
  });

  it('renders skipped checks as muted info lines without any panel', () => {
    const markup = render({ hints: ['Pemeriksaan jumlah publikasi dilewati: data penelitian belum terverifikasi.'] });
    expect(markup).toContain('Pemeriksaan jumlah publikasi dilewati');
    expect(markup).not.toContain('galat harus diperbaiki');
    expect(markup).not.toContain('peringatan memerlukan catatan');
  });
});
