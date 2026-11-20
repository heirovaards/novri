import { DomainError } from '../../shared/domain-error';

/**
 * Converts between an official table code and its URL/file slug, in either direction:
 * `'3a2'` and `'3.A.2'` both answer `{ code: '3.A.2', slug: '3a2' }`.
 *
 * Every code in the instrument has single-character segments (`1.A.1`, `1.B`, `5.1`, `6`), so the
 * slug is the code without its dots and the code is the slug with one dot between every
 * character. Nothing else in the registry has to special-case `5.1` or `6`.
 */
export function parseTableCode(input: string): { code: string; slug: string } {
  const trimmed = input.trim();
  const slug = trimmed.replaceAll('.', '').toLowerCase();

  if (!/^[0-9a-z]{1,5}$/.test(slug)) throw new DomainError('INVALID_INPUT', `Kode tabel tidak dikenal: ${input}`);

  const code = [...slug].map((segment) => segment.toUpperCase()).join('.');
  return { code, slug };
}
