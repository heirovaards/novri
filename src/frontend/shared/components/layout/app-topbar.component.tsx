import { PanelLeft } from 'lucide-react';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { NotificationCounts } from '@backend/features/notifications/queries/get-notification-counts.query';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { AppLogo } from './app-logo.component';
import { PeriodSwitcher } from './period-switcher.component';
import { NotificationBell } from './notification-bell.component';
import { UserMenu } from './user-menu.component';

export function AppTopbar({
  user,
  activePeriod,
  notifications,
  sidebarExpanded,
  onToggleSidebar,
}: {
  user: SessionUser;
  activePeriod: ResolvedPeriod | null;
  notifications: NotificationCounts;
  sidebarExpanded?: boolean;
  onToggleSidebar: () => void;
}) {
  return (
    <header className="flex h-14 min-w-0 items-center justify-between gap-2 border-b border-border bg-card px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Buka/tutup sidebar"
                aria-expanded={sidebarExpanded}
                onClick={onToggleSidebar}
              >
                <PanelLeft className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Buka/tutup sidebar</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <AppLogo className="hidden shrink-0 sm:block" priority />
        <span className="bg-border hidden h-7 w-px shrink-0 sm:block" />
        <span className="text-muted-foreground hidden truncate text-sm md:inline">Prodi Sistem Informasi · FBTI</span>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <PeriodSwitcher activePeriod={activePeriod} />
        <NotificationBell notifications={notifications} />
        <UserMenu user={user} />
      </div>
    </header>
  );
}
