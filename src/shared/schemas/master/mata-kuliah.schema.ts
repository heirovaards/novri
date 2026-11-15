import { z } from 'zod';
import '../common/zod-error-map-id';

export const mataKuliahSchema = z.object({
  id: z.string().uuid().optional(),
  kode: z.string().trim().min(1).max(50),
  nama: z.string().trim().min(1).max(200),
  sks: z.number().int().min(1).max(8),
  semester: z.number().int().min(1).max(14),
  pengampuDosenIds: z.array(z.string().uuid()).default([]),
});
