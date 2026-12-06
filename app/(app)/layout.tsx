import { cookies } from 'next/headers';
import { requireSessionUser } from '@backend/auth/require-session-user';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getNotificationCountsQuery } from '@backend/features/notifications/queries/get-notification-counts.query';
import { AppShell } from '@frontend/shared/components/layout/app-shell.component';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSessionUser();
  const [collapsedCookie, activePeriod, notifications] = await Promise.all([
    cookies().then((store) => store.get('sidebar-collapsed')?.value),
    getActivePeriodQuery(),
    getNotificationCountsQuery(),
  ]);

  return (
    <AppShell user={user} activePeriod={activePeriod} notifications={notifications} initialCollapsed={collapsedCookie === 'true'}>
      {children}
    </AppShell>
  );
}
