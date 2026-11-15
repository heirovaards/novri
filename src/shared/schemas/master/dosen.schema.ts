import { z } from 'zod';
import '../common/zod-error-map-id';

const dosenYearStatusSchema = z.object({
  academicYearId: z.string().uuid(),
  isDtpr: z.boolean(),
  jabatanStrukturalId: z.string().uuid().nullable(),
});

export const dosenSchema = z.object({
  id: z.string().uuid().optional(),
  nidn: z
    .string()
    .trim()
    .regex(/^\d{8,16}$/, 'NIDN harus 8–16 digit angka.'),
  nama: z.string().trim().min(1).max(200),
  pendidikanTerakhir: z.enum(['S1', 'S2', 'S3', 'Sp-1', 'Sp-2', 'Profesi']).nullable().optional(),
  jabatanFungsional: z.enum(['Tenaga Pengajar', 'Asisten Ahli', 'Lektor', 'Lektor Kepala', 'Guru Besar']).nullable().optional(),
  yearStatuses: z.array(dosenYearStatusSchema).default([]),
});
