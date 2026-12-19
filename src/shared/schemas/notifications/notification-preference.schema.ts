import { z } from 'zod';
import '../common/zod-error-map-id';

export const notificationPreferenceSchema = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
});

export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;
