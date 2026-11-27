import { z } from 'zod';

/**
 * `setCpmkMataKuliahAction`'s input: the full target set of `mata_kuliah` ids for one CPMK
 * (PRD §8.16). Not built on `entryIntentSchema` — `cpmk_mk` is a plain join table with no
 * fields of its own, so this is a row-set replace, not a `saveEntry`-shaped write (same
 * reasoning as `verifyEntriesSchema`, a plain `z.object` for a different non-entry write).
 */
export const cpmkMataKuliahSchema = z.object({
  cpmkId: z.uuid(),
  mataKuliahIds: z.array(z.uuid()),
});
