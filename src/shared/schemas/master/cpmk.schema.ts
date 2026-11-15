import { z } from 'zod';
import '../common/zod-error-map-id';

export const cpmkSchema = z.object({
  id: z.string().uuid().optional(),
  cplId: z.string().uuid(),
  kode: z.string().trim().min(1).max(50),
  deskripsi: z.string().trim().min(1),
});
