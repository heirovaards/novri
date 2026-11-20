import { and, getTableColumns, isNull, ne, sql } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { Rule } from '../rule.type';

type KeyField = {
  key: string;
  /** Compared with `lower()`, like the partial unique index behind it. */
  caseInsensitive?: boolean;
  /** Mirrors a `coalesce(col, '')` index: two empty values collide instead of being distinct. */
  nullsCollide?: boolean;
};

type UniqueKey = { fields: KeyField[]; subject: string };

/**
 * The six entities of TRD §14.3 and the key each is unique on, as data rather than branches —
 * every one of them mirrors a partial unique index declared on its table, so the rule and the
 * database agree on what counts as a duplicate. `subject` is what PRD §10's `<Nilai>` names;
 * where the key is a reference id the row cannot name it without a join, so it says which field
 * collided instead.
 *
 * `dana` and `fleksibilitas` carry two indexes each, one on the reference option and one on the
 * free-text label, because a row uses one or the other; the spec follows the row.
 */
const uniqueKeys: Partial<Record<EntityType, (row: Record<string, unknown>) => UniqueKey>> = {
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

/**
 * V-22 (PRD §10): no other live entry of this table shares the entry's key. The partial unique
 * indexes enforce it too; this rule is what gives the user the Indonesian message before the
 * database rejects the write with its own.
 */
export const ruleV22UniqueWithinTable: Rule = {
  id: 'V-22',
  severity: 'error',
  appliesTo: Object.keys(uniqueKeys) as EntityType[],
  check: async (ctx) => {
    const specFor = uniqueKeys[ctx.entityType];
    if (!specFor) return null;

    const row = ctx.row as Record<string, unknown>;
    const key = specFor(row);
    const table = getEntityConfig(ctx.entityType).table;
    const columns = getTableColumns(table) as Record<string, unknown>;

    const conditions = [sql`${columns.prodiId} = ${ctx.prodiId}`, isNull(columns.deletedAt as Parameters<typeof isNull>[0])];
    for (const field of key.fields) {
      const column = columns[field.key];
      if (!column) return null;
      const value = row[field.key];
      const isEmpty = value === null || value === undefined || value === '';

      // Postgres treats NULLs as distinct in a unique index, so an empty key is not a duplicate
      // unless the index coalesces it — the one place a blank still has to be reported.
      if (isEmpty && !field.nullsCollide) return null;

      conditions.push(
        field.caseInsensitive ? sql`lower(coalesce(${column}, '')) = lower(${isEmpty ? '' : String(value)})` : sql`${column} = ${value}`,
      );
    }

    const id = columns.id;
    if (row.id && id) conditions.push(ne(id as Parameters<typeof ne>[0], row.id));

    const [duplicate] = await ctx.tx
      .select({ found: sql<number>`1` })
      .from(table)
      .where(and(...conditions))
      .limit(1);
    if (!duplicate) return null;

    return { ruleId: 'V-22', severity: 'error' as const, field: key.fields.at(-1)?.key, message: `${key.subject} sudah ada di tabel ini.` };
  },
};
