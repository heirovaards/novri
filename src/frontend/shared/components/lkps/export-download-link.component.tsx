'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { toast } from 'sonner';
import { buttonVariants } from '../ui/button';

export type ExportDownloadLinkProps = {
  href: string;
  children: ReactNode;
  variant?: 'default' | 'outline' | 'link';
  size?: 'default' | 'sm';
  className?: string;
  ariaLabel?: string;
};

/**
 * Plain `<a href download>` link for Excel/ZIP exports (Phase 16 step 9) that announces the
 * download via toast ("Menyiapkan berkas ekspor…", DESIGN §9.3) while keeping the page interactive.
 */
export function ExportDownloadLink({ href, children, variant = 'link', size = 'default', className, ariaLabel }: ExportDownloadLinkProps) {
  const linkClass =
    variant === 'link'
      ? cn('inline-flex items-center gap-1.5 text-[13px] leading-[19px] text-brand-600 underline underline-offset-2', className)
      : cn(buttonVariants({ variant, size }), className);

  return (
    <a
      href={href}
      download
      aria-label={ariaLabel}
      onClick={() => {
        toast.info('Menyiapkan berkas ekspor…');
      }}
      className={linkClass}
    >
      {children}
    </a>
  );
}
