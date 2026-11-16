import { z } from 'zod';

export const deleteUnlinkedFileSchema = z.object({
  fileId: z.uuid(),
});
