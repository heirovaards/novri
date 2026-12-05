import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';

/** A blank number input arrives as `''`; the column wants `null`. Same shape `dataMahasiswaSchema`'s `nullableCount` uses. */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/** `kepuasan_item`'s four percentage columns (PRD §8.18: "dec 0–100"), decimal, not integer. */
const nullablePercent = z
  .union([z.literal(''), z.coerce.number().min(0).max(100)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One `kepuasan_item` row. `kemampuan` is deliberately absent: the client never sends it — the row
 * is positional (index *i* of the parent's `items` tuple is always `kemampuanLulusanOptions[i]`),
 * written by `saveKepuasanPenggunaAction` from the shared constant, never trusted from input.
 */
const kepuasanItemSchema = z.object({
  pctSangatBaik: nullablePercent,
  pctBaik: nullablePercent,
  pctCukup: nullablePercent,
  pctKurang: nullablePercent,
  rencanaTindakLanjut: nullableText(2000),
});

/**
 * Tabel 2.B.6 Kepuasan Pengguna Lulusan (PRD §8.18) — type S, anchored to TS, one `kepuasan_survey`
 * row with exactly seven `kepuasan_item` children. `academicYearId` is not a field here:
 * `saveKepuasanPenggunaAction` pins it to `period.ts.id` itself, the same treatment
 * `saveIdentitasPengusulAction` gives `periodId` for its own type S row.
 *
 * `requireOnSubmit` only walks top-level keys, so the nested 7×5 required-on-submit fields (every
 * percentage and every row's Rencana Tindak Lanjut, per PRD §8.18) need a bespoke `superRefine`
 * instead, addressing issues at `['items', index, field]` so the form's `errors.items?.[index]?.
 * [field]` lookup lines up.
 */
export const kepuasanPenggunaSchema = entryIntentSchema
  .extend({
    jumlahResponden: nullableCount,
    items: z
      .array(kepuasanItemSchema)
      .length(7)
      // `.default()` substitutes this value verbatim, with no parse of its own — unlike every
      // other field in this file, where `.default(null)` is itself the already-normalised shape.
      // `kepuasanItemSchema.parse({})` runs each item's own defaulting once, so a missing `items`
      // still gets seven fully-`null` rows, not seven empty objects.
      .default(() => Array.from({ length: 7 }, () => kepuasanItemSchema.parse({}))),
  })
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;

    if (value.jumlahResponden === null) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['jumlahResponden'] });

    value.items.forEach((item, index) => {
      (['pctSangatBaik', 'pctBaik', 'pctCukup', 'pctKurang', 'rencanaTindakLanjut'] as const).forEach((field) => {
        if (item[field] === null) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['items', index, field] });
      });
    });
  });
