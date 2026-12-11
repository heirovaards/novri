import { z } from 'zod';
import '../common/zod-error-map-id';

export const reopenPeriodSchema = z.object({
  periodId: z.string().uuid(),
  reason: z.string().trim().min(10, 'Alasan pembukaan kembali minimal 10 karakter.').max(1000),
});
