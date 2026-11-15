import { z } from 'zod';

export const archiveMasterRecordSchema = z.object({
  master: z.enum(['dosen', 'mahasiswa', 'mitra', 'mata_kuliah', 'profil_lulusan', 'cpl', 'cpmk']),
  id: z.string().uuid(),
  archived: z.boolean(),
});
