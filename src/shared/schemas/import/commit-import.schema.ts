import { z } from 'zod';
import '../common/zod-error-map-id';

export const commitImportSchema = z.object({
  jobId: z.string().uuid(),
  updateExisting: z.boolean().default(false),
});
