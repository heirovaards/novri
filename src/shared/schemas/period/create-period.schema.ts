import { z } from 'zod';
import '../common/zod-error-map-id';

export const createPeriodSchema = z.object({
  tsYearId: z.string().uuid(),
});
