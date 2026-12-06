import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * Tabel 6 Kesesuaian Visi, Misi (PRD §8.34) — type S, one row per period, upserted by
 * `saveVisiMisiAction`. None of the five fields is marked **ID** in the instrument (unlike
 * `identitasPengusulSchema`'s "Perguruan Tinggi"), so all five are draft-optional, submit-required
 * through `requireOnSubmit` — a half-written Visi Misi can still be saved as a draft.
 */
export const visiMisiSchema = entryIntentSchema
  .extend({
    visiPt: nullableText(5000),
    visiUpps: nullableText(5000),
    visiKeilmuanPs: nullableText(5000),
    misiPt: nullableText(5000),
    misiUpps: nullableText(5000),
  })
  .superRefine(requireOnSubmit(['visiPt', 'visiUpps', 'visiKeilmuanPs', 'misiPt', 'misiUpps']));
