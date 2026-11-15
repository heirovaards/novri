import { z } from 'zod';
import '../common/zod-error-map-id';

export const validationSettingsSchema = z
  .object({
    min: z.number().int().min(1),
    max: z.number().int().min(1),
  })
  .refine((data) => data.min < data.max, { message: 'Minimum harus lebih kecil dari maksimum.', path: ['max'] });
