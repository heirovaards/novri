'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { appRoutes } from '@shared/constants/app-routes';
import { AppLogo } from '../../../shared/components/layout/app-logo.component';
import { Button } from '../../../shared/components/ui/button';

function buildFallbackRefId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ERR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  }
  return 'ERR-CLIENT';
}

export function AppErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [fallbackRefId] = useState(buildFallbackRefId);
  const referenceId = error.digest ?? fallbackRefId;

  useEffect(() => {
    console.error(`[${referenceId}]`, error);
  }, [error, referenceId]);

  return (
    <section
      role="alert"
      aria-labelledby="app-error-heading"
      className="bg-background text-foreground flex min-h-[70vh] items-center justify-center px-4 py-12"
    >
      <div className="card-elev flex w-full max-w-md flex-col items-center gap-5 rounded-lg bg-card px-8 py-10 text-center">
        <AppLogo className="h-12" priority />
        <div className="flex flex-col items-center gap-2">
          <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle aria-hidden className="size-5" />
          </div>
          <h1 id="app-error-heading" className="text-lg font-bold">
            Terjadi kesalahan
          </h1>
        </div>
        <p className="text-muted-foreground text-sm">
          Permintaan Anda tidak dapat diproses saat ini. Silakan coba lagi, atau hubungi Admin Sistem jika masalah berlanjut.
        </p>
        <p className="rounded-md bg-muted px-3 py-1.5 font-mono text-xs text-muted-foreground">
          Kode referensi: <span className="font-semibold text-foreground">{referenceId}</span>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button type="button" onClick={reset}>
            Coba lagi
          </Button>
          <Button asChild variant="outline">
            <Link href={appRoutes.dashboard}>Kembali ke Dashboard</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
