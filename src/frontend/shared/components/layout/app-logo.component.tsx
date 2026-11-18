import Image from 'next/image';
import { cn } from 'cn';

/**
 * Two trimmed 232×89 assets from the design canvas: `logo-uaj.png` has dark lettering for light
 * surfaces, `logo-uaj-on-dark.png` has white lettering for the navy panels. `tone` names the
 * background it sits on, not the artwork.
 */
export function AppLogo({ tone = 'light', className, priority = false }: { tone?: 'light' | 'dark'; className?: string; priority?: boolean }) {
  return (
    <Image
      src={tone === 'dark' ? '/logo-uaj-on-dark.png' : '/logo-uaj.png'}
      alt="Universitas Katolik Indonesia Atma Jaya"
      width={232}
      height={89}
      className={cn('h-9 w-auto', className)}
      priority={priority}
    />
  );
}
