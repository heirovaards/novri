import { z } from 'zod';
import '../common/zod-error-map-id';

export const mahasiswaSchema = z.object({
  id: z.string().uuid().optional(),
  nim: z.string().trim().min(6, 'NIM harus 6–20 karakter.').max(20, 'NIM harus 6–20 karakter.'),
  nama: z.string().trim().min(1).max(200),
  angkatanYearId: z.string().uuid(),
  jalur: z.enum(['reguler', 'rpl']),
  isAfirmasi: z.boolean().default(false),
  isKebutuhanKhusus: z.boolean().default(false),
  status: z.enum(['aktif', 'lulus', 'cuti', 'mengundurkan_diri', 'do']),
});
