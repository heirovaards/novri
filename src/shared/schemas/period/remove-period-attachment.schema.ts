import { z } from 'zod';
import { periodAttachmentKinds } from '@shared/constants/period-attachment-kinds';

export const removePeriodAttachmentSchema = z.object({
  kind: z.enum(periodAttachmentKinds),
});
