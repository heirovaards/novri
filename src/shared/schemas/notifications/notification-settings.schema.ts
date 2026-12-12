import { z } from 'zod';
import '../common/zod-error-map-id';

export const notificationSettingsSchema = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  notifyOnSubmitted: z.boolean(),
  notifyOnReturned: z.boolean(),
});

export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
