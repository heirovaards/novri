import { z } from 'zod';
import '../common/zod-error-map-id';

export const profilLulusanSchema = z.object({
  id: z.string().uuid().optional(),
  kode: z.string().trim().min(1).max(50),
  deskripsi: z.string().trim().min(1),
});
