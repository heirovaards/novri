import Link from 'next/link';
import { Construction } from 'lucide-react';
import type { PlannedPage } from '@shared/constants/planned-pages';
import { appRoutes } from '@shared/constants/app-routes';
import { Button } from '../../../shared/components/ui/button';
import { AppLogo } from '../../../shared/components/layout/app-logo.component';

export function UnderConstructionScreen({ page }: { page: PlannedPage }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="card-elev flex w-full max-w-xl flex-col items-center gap-5 rounded-lg bg-card px-8 py-10 text-center">
        <AppLogo className="h-12" priority />

        <span className="bg-warning-soft text-warning-soft-fg inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
          <Construction aria-hidden className="size-3.5" />
          Sedang dibangun
        </span>

        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{page.group}</p>
          <h1 className="text-xl font-bold">{page.title}</h1>
        </div>

        <p className="text-muted-foreground max-w-md text-sm">
          Halaman ini sudah direncanakan tetapi belum dikembangkan. Pengembangan dijadwalkan pada <strong className="text-foreground">Fase {page.phase}</strong> (Sprint {page.sprint}).
        </p>

        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button asChild>
            <Link href={appRoutes.dashboard}>Kembali ke Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
