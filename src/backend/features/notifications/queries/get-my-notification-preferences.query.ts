import { eq } from 'drizzle-orm';
import { notificationSettingsSchema, type NotificationSettings } from '@shared/schemas/notifications/notification-settings.schema';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { notificationPreferenceTable } from '../../../db/tables/notification-preference.table';
import { pushSubscriptionTable } from '../../../db/tables/push-subscription.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadProdiSetting } from '../../settings/lib/load-prodi-setting';

export type MyNotificationPreferences = {
  emailEnabled: boolean;
  pushEnabled: boolean;
  prodiEmailEnabled: boolean;
  prodiPushEnabled: boolean;
  vapidPublicKey: string | null;
  pushTransportMode: 'sandbox' | 'live';
  subscriptionCount: number;
  subscribedEndpoints: string[];
};

const DEFAULT_PRODI_SETTINGS: NotificationSettings = {
  emailEnabled: true,
  pushEnabled: true,
  notifyOnSubmitted: true,
  notifyOnReturned: true,
};

function resolvePushConfig(): { vapidPublicKey: string | null; pushTransportMode: 'sandbox' | 'live' } {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || null;
  const subject = process.env.VAPID_SUBJECT?.trim() || null;
  const isLive = process.env.NOTIFICATION_TRANSPORT !== 'sandbox' && Boolean(publicKey && privateKey && subject);
  return {
    vapidPublicKey: publicKey,
    pushTransportMode: isLive ? 'live' : 'sandbox',
  };
}

export async function getMyNotificationPreferencesQuery(): Promise<MyNotificationPreferences> {
  const user = await requireSessionUser();
  const prodiId = await getCurrentProdiId();

  const [prefRow] = await db
    .select({
      emailEnabled: notificationPreferenceTable.emailEnabled,
      pushEnabled: notificationPreferenceTable.pushEnabled,
    })
    .from(notificationPreferenceTable)
    .where(eq(notificationPreferenceTable.userId, user.id))
    .limit(1);

  const subscriptions = await db
    .select({ endpoint: pushSubscriptionTable.endpoint })
    .from(pushSubscriptionTable)
    .where(eq(pushSubscriptionTable.userId, user.id));

  const rawProdiSettings = await loadProdiSetting<unknown>(prodiId, 'notification_delivery');
  const parsedProdi = notificationSettingsSchema.safeParse(rawProdiSettings);
  const prodiSettings = parsedProdi.success ? parsedProdi.data : DEFAULT_PRODI_SETTINGS;

  const { vapidPublicKey, pushTransportMode } = resolvePushConfig();

  return {
    emailEnabled: prefRow?.emailEnabled ?? true,
    pushEnabled: prefRow?.pushEnabled ?? true,
    prodiEmailEnabled: prodiSettings.emailEnabled,
    prodiPushEnabled: prodiSettings.pushEnabled,
    vapidPublicKey,
    pushTransportMode,
    subscriptionCount: subscriptions.length,
    subscribedEndpoints: subscriptions.map((sub) => sub.endpoint),
  };
}
