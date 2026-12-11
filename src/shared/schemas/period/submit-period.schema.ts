import { z } from 'zod';
import '../common/zod-error-map-id';

export const submitPeriodSchema = z.object({
  periodId: z.string().uuid(),
  acknowledgeGaps: z.boolean().default(false),
});
