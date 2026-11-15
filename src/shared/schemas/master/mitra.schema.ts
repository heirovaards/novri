import { z } from 'zod';
import '../common/zod-error-map-id';

export const mitraSchema = z.object({
  id: z.string().uuid().optional(),
  nama: z.string().trim().min(1).max(200),
  jenisId: z.string().uuid().nullable().optional(),
  negara: z.string().trim().min(1).max(100).default('Indonesia'),
});
