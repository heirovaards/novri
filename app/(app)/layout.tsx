import { cookies } from 'next/headers';
import { requireSessionUser } from '@backend/auth/require-session-user';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { AppShell } from '@frontend/shared/components/layout/app-shell.component';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSessionUser();
  const [collapsedCookie, activePeriod] = await Promise.all([cookies().then((store) => store.get('sidebar-collapsed')?.value), getActivePeriodQuery()]);

  return (
    <AppShell user={user} activePeriod={activePeriod} initialCollapsed={collapsedCookie === 'true'}>
      {children}
    </AppShell>
  );
}
