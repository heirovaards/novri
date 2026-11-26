import { z } from 'zod';
import '../common/zod-error-map-id';
import { spmiUnitLevelValues } from '@shared/constants/spmi-unit-level-values';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank input arrives as `''`; the column wants `null`. See `program-studi-upps.schema.ts`. */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/** An integer count typed in the UI; a blank draft field arrives as `''` and the column wants `null`. */
const nullableInt = (max: number) =>
  z
    .union([z.literal(''), z.coerce.number().int().min(0).max(max)])
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 1.B Unit SPMI dan SDM (PRD §8.10) — type E, period-scoped, owner Prodi.
 *
 * "Unit SPMI" is the instrument's **ID** field (PRD §8.10 marks it "✓ ID") and stays required for
 * "Simpan Draf"; "Nama Unit SPMI" and the four counts are enforced only on "Ajukan" through
 * `requireOnSubmit`, matching `entity-registry.ts`'s `spmi_unit.requiredOnSubmit`.
 *
 * `levelCustom` is the free-text companion for the "Lainnya" option. It is required on submit
 * only when `level` is `'Lainnya'` — a separate `superRefine` from `requireOnSubmit`, because that
 * helper has no notion of "required depending on another field".
 *
 * The three evidence slots (`dokumenSpmiFileIds`, `buktiCertifiedFileIds`, `laporanAuditFileIds`)
 * replace `entryIntentSchema`'s single `buktiFileIds` — Tabel 1.B is the one table in the
 * instrument with three named Link Bukti columns (`biblio/books/codebase_patterns/
 * entry_workflow_engine.md`). Their required-ness (including `buktiCertifiedFileIds`'s "only when
 * Certified > 0") is V-02's job, driven by `entity-registry.ts`'s `evidenceSlots`, not this schema.
 *
 * V-08 (Certified + Non Certified = Jumlah Auditor) is a database-level rule, not a schema check:
 * it needs all three numbers present and compares them only once they are, which belongs to the
 * rule engine rather than a `superRefine` here.
 */
export const unitSpmiSchema = entryIntentSchema
  .omit({ buktiFileIds: true })
  .extend({
    level: z.enum(spmiUnitLevelValues),
    levelCustom: nullableText(255),
    nama: nullableText(255),
    jumlahAuditor: nullableInt(9999),
    certified: nullableInt(9999),
    nonCertified: nullableInt(9999),
    frekuensiPerTahun: nullableInt(9999),
    dokumenSpmiFileIds: z.array(z.uuid()).default([]),
    buktiCertifiedFileIds: z.array(z.uuid()).default([]),
    laporanAuditFileIds: z.array(z.uuid()).default([]),
  })
  .superRefine(requireOnSubmit(['nama', 'jumlahAuditor', 'certified', 'nonCertified', 'frekuensiPerTahun']))
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit' || value.level !== 'Lainnya') return;
    if (value.levelCustom === null) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['levelCustom'] });
  });
