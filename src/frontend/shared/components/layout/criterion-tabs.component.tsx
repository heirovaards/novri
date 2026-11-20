import Link from 'next/link';
import { cn } from 'cn';

export type CriterionTab = { code: string; href: string };

/**
 * Tabs that are links, so DESIGN §11.7 applies: `aria-current="page"` on the active one and no
 * ARIA tab pattern. The sibling list comes from the screen, which reads `lkpsTableRegistry` on
 * the server — a frontend component may not reach the registry itself.
 */
export function CriterionTabs({ tables, activeCode }: { tables: CriterionTab[]; activeCode: string }) {
  return (
    <nav aria-label="Tabel dalam kriteria ini" className="mb-4 overflow-x-auto border-b border-border">
      <ul className="flex min-w-max items-center gap-1">
        {tables.map((table) => {
          const isActive = table.code === activeCode;

          return (
            <li key={table.code}>
              <Link
                href={table.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-block border-b-2 px-3 py-2 font-mono text-[13px] leading-[19px] transition-colors',
                  isActive ? 'border-brand-500 font-semibold text-brand-700' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {table.code}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
