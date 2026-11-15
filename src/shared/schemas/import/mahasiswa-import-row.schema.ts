import { z } from 'zod';
import '../common/zod-error-map-id';

export const mahasiswaImportRowSchema = z.object({
  nim: z
    .string()
    .trim()
    .min(6, 'NIM harus 6–20 karakter.')
    .max(20, 'NIM harus 6–20 karakter.'),
  nama: z.string().trim().min(1, 'Nama wajib diisi.'),
  angkatanStartYear: z.number().int(),
  jalur: z.enum(['reguler', 'rpl']),
  isAfirmasi: z.boolean(),
  isKebutuhanKhusus: z.boolean(),
  status: z.enum(['aktif', 'lulus', 'cuti', 'mengundurkan_diri', 'do']),
});
