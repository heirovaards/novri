import { cookies } from 'next/headers';
import { requireSessionUser } from '@backend/auth/require-session-user';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getNotificationCountsQuery } from '@backend/features/notifications/queries/get-notification-counts.query';
import { getDemoSessionDeadlineQuery } from '@backend/features/auth/queries/get-demo-session-deadline.query';
import { AppShell } from '@frontend/shared/components/layout/app-shell.component';
import { DemoSessionGuard } from '@frontend/shared/components/layout/demo-session-guard.component';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSessionUser();
  const [collapsedCookie, activePeriod, notifications, demoDeadline] = await Promise.all([
    cookies().then((store) => store.get('sidebar-collapsed')?.value),
    getActivePeriodQuery(),
    getNotificationCountsQuery(),
    getDemoSessionDeadlineQuery(),
  ]);

  return (
    <AppShell user={user} activePeriod={activePeriod} notifications={notifications} initialCollapsed={collapsedCookie === 'true'}>
      {demoDeadline && <DemoSessionGuard expiresAt={demoDeadline} />}
      {children}
    </AppShell>
  );
}
