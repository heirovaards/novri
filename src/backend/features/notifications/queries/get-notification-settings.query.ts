import { notificationSettingsSchema, type NotificationSettings } from '@shared/schemas/notifications/notification-settings.schema';
import { requireCapability } from '../../../auth/require-capability';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadProdiSetting } from '../../settings/lib/load-prodi-setting';

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  emailEnabled: true,
  pushEnabled: true,
  notifyOnSubmitted: true,
  notifyOnReturned: true,
};

export async function getNotificationSettingsQuery(): Promise<NotificationSettings> {
  await requireCapability('settings.validation');
  const prodiId = await getCurrentProdiId();

  const raw = await loadProdiSetting<unknown>(prodiId, 'notification_delivery');
  const parsed = notificationSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_NOTIFICATION_SETTINGS;
}
