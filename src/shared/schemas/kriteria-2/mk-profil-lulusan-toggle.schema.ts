import { z } from 'zod';
import '../common/zod-error-map-id';

/**
 * One 2.B.1 cell toggle (PRD §8.14): `mk_pl` is a plain join table with no value column, so a
 * "cell save" is an insert-or-delete of this pair, not an entity field write — no
 * `entryIntentSchema`, no `saveEntry`.
 */
export const mkProfilLulusanToggleSchema = z.object({
  mataKuliahId: z.uuid(),
  profilLulusanId: z.uuid(),
  mapped: z.boolean(),
});
