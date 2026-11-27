import { z } from 'zod';
import '../common/zod-error-map-id';

/**
 * Input to `toggleCplProfilLulusanAction` (PRD §8.15, Tabel 2.B.2). A cell toggle writes a plain
 * `cpl_pl` join row directly — it never goes through `saveEntry`, so this carries no draft/submit
 * intent the way every other kriteria-2 schema does.
 */
export const cplProfilLulusanToggleSchema = z.object({
  cplId: z.uuid(),
  profilLulusanId: z.uuid(),
  checked: z.boolean(),
});
