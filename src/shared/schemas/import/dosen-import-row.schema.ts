import { z } from 'zod';
import '../common/zod-error-map-id';

export const dosenImportRowSchema = z.object({
  nidn: z
    .string()
    .trim()
    .regex(/^\d{8,16}$/, 'NIDN harus 8–16 digit angka.'),
  nama: z.string().trim().min(1, 'Nama wajib diisi.'),
  pendidikanTerakhir: z.enum(['S1', 'S2', 'S3', 'Sp-1', 'Sp-2', 'Profesi']).nullable(),
  jabatanFungsional: z.enum(['Tenaga Pengajar', 'Asisten Ahli', 'Lektor', 'Lektor Kepala', 'Guru Besar']).nullable(),
  isDtpr: z.boolean(),
  jabatanStrukturalLabel: z.string().trim().nullable(),
});
