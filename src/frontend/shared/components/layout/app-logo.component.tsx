import Image from 'next/image';
import { cn } from 'cn';

/**
 * `tone` names the background the logo sits on, not the artwork.
 *
 * The light asset is the supplied 400×400 square, whose artwork sits in a centred band with
 * padding around it; the dark asset is already trimmed to 232×89. The wrapper fixes both to the
 * trimmed aspect and lets `object-cover` crop the square's padding away, so the two render at
 * the same visual size. Drop the wrapper if a trimmed light asset ever replaces the square.
 *
 * `self-start shrink-0` matters: in a flex parent the default `stretch` would blow the wrapper's
 * width out and make `object-cover` crop deep into the artwork.
 */
const SOURCES = {
  light: '/logo_atma_jaya_ref.png',
  dark: '/logo-uaj-on-dark.png',
} as const;

export function AppLogo({ tone = 'light', className, priority = false }: { tone?: 'light' | 'dark'; className?: string; priority?: boolean }) {
  return (
    <span className={cn('relative block aspect-[232/89] h-9 shrink-0 self-start overflow-hidden', className)}>
      <Image src={SOURCES[tone]} alt="Universitas Katolik Indonesia Atma Jaya" fill sizes="240px" className="object-cover" priority={priority} />
    </span>
  );
}
