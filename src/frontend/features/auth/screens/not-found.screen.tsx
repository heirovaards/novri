import Link from 'next/link';
import { appRoutes } from '@shared/constants/app-routes';
import { AppLogo } from '../../../shared/components/layout/app-logo.component';

export function NotFoundScreen() {
  return (
    <main className="bg-background text-foreground flex min-h-screen items-center justify-center px-4">
      <div className="card-elev flex w-full max-w-md flex-col items-center gap-5 rounded-lg bg-card px-8 py-10 text-center">
        <AppLogo className="h-12" priority />
        <div className="space-y-1">
          <p className="text-muted-foreground text-4xl font-bold">404</p>
          <h1 className="text-lg font-bold">Halaman tidak ditemukan</h1>
        </div>
        <p className="text-muted-foreground text-sm">Alamat yang Anda buka tidak ada dalam Sistem Informasi LKPS.</p>
        <Link
          href={appRoutes.dashboard}
          className="bg-primary text-primary-foreground focus-visible:outline-ring rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </main>
  );
}
