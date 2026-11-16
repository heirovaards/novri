import { z } from 'zod';
import { periodAttachmentKinds } from '@shared/constants/period-attachment-kinds';

export const periodAttachmentSchema = z.object({
  kind: z.enum(periodAttachmentKinds),
  fileId: z.uuid(),
});
