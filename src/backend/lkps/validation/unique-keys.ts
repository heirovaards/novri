import type { EntityType } from '@shared/types/entity-type.type';

export type KeyField = {
  key: string;
  /** Compared with `lower()`, like the partial unique index behind it. */
  caseInsensitive?: boolean;
  /** Mirrors a `coalesce(col, '')` index: two empty values collide instead of being distinct. */
  nullsCollide?: boolean;
};

export type UniqueKey = { fields: KeyField[]; subject: string };

/**
 * The six entities of TRD §14.3 and the key each is unique on, as data rather than branches —
 * every one of them mirrors a partial unique index declared on its table, so the rule and the
 * database agree on what counts as a duplicate. `subject` is what PRD §10's `<Nilai>` names;
 * where the key is a reference id the row cannot name it without a join, so it says which field
 * collided instead.
 *
 * `dana` and `fleksibilitas` carry two indexes each, one on the reference option and one on the
 * free-text label, because a row uses one or the other; the spec follows the row.
 *
 * Split into its own file (rather than living in `check-unique-within-table.ts`) because
 * `ruleV22UniqueWithinTable.appliesTo` needs this map's keys too, and `check-single-export`
 * allows only one runtime export per file.
 */
export const uniqueKeys: Partial<Record<EntityType, (row: Record<string, unknown>) => UniqueKey>> = {
  dana: (row) =>
    row.kategoriId
      ? { fields: [{ key: 'kind' }, { key: 'kategoriId' }], subject: row.kind === 'sumber' ? 'Sumber dana ini' : 'Penggunaan dana ini' }
      : { fields: [{ key: 'kind' }, { key: 'labelCustom', caseInsensitive: true }], subject: String(row.labelCustom ?? '') },
  fleksibilitas: (row) =>
    row.bentukId
      ? { fields: [{ key: 'bentukId' }], subject: 'Bentuk pembelajaran ini' }
      : { fields: [{ key: 'labelCustom', caseInsensitive: true }], subject: String(row.labelCustom ?? '') },
  ewmp: () => ({ fields: [{ key: 'dosenId' }, { key: 'academicYearId' }], subject: 'EWMP dosen ini untuk tahun yang sama' }),
  tendik_kualifikasi: () => ({ fields: [{ key: 'academicYearId' }, { key: 'jenisId' }], subject: 'Data tendik untuk jenis dan tahun ini' }),
  prasarana: (row) => ({ fields: [{ key: 'nama', caseInsensitive: true }], subject: String(row.nama ?? '') }),
  mhs_asal: (row) => ({
    fields: [{ key: 'kategori' }, { key: 'rincian', caseInsensitive: true, nullsCollide: true }],
    subject: String(row.rincian ?? '') || 'Rincian asal ini',
  }),
};
