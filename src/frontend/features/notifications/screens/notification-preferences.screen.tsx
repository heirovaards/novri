import { requireSessionUser } from '@backend/auth/require-session-user';
import { getMyNotificationPreferencesQuery } from '@backend/features/notifications/queries/get-my-notification-preferences.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NotificationPreferencesPanel } from '../components/notification-preferences-panel.component';

export async function NotificationPreferencesScreen() {
  await requireSessionUser();
  const initial = await getMyNotificationPreferencesQuery();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Preferensi Notifikasi"
        breadcrumb="Akun · Pengaturan pengiriman email dan Web Push pribadi"
      />
      <NotificationPreferencesPanel initial={initial} />
    </div>
  );
}
