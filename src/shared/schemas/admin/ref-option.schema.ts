import { z } from 'zod';
import '../common/zod-error-map-id';

export const refOptionSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum([
    'peringkat_akreditasi',
    'jabatan_struktural',
    'sumber_dana',
    'penggunaan_dana',
    'jenis_tendik',
    'bentuk_pembelajaran',
    'sumber_rekognisi',
    'jenis_hibah',
    'jenis_hki',
    'jenis_pengembangan_dtpr',
    'jenis_tata_kelola',
    'jenis_mitra',
  ]),
  label: z.string().trim().min(1).max(200),
  defaultSks: z.number().int().min(0).optional(),
});
