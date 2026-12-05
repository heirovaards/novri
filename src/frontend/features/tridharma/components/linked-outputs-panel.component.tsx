import type { LinkedOutputRow } from '@backend/features/tridharma/queries/list-linked-outputs.query';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';

const SECTION_LABEL: Record<LinkedOutputRow['entityType'], string> = {
  publikasi: 'Publikasi terkait',
  hki: 'HKI terkait',
  diseminasi: 'Diseminasi terkait',
};

/**
 * The read-only "Publikasi terkait" / "HKI terkait" / "Diseminasi terkait" side-sheet sections
 * (PRD §8.22, §8.28) — a Penelitian's `rows` only ever carry `publikasi`/`hki` entries and a PkM's
 * only `diseminasi`/`hki` ones, so grouping and rendering only the non-empty sections is enough to
 * serve both tables without being told which one it is on.
 */
export function LinkedOutputsPanel({ rows }: { rows: LinkedOutputRow[] }) {
  if (rows.length === 0) return null;

  const sections = (['publikasi', 'hki', 'diseminasi'] as const).map((entityType) => ({ entityType, items: rows.filter((row) => row.entityType === entityType) })).filter((section) => section.items.length > 0);

  return (
    <div className="flex flex-col gap-3">
      {sections.map((section) => (
        <div key={section.entityType} className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-foreground">{SECTION_LABEL[section.entityType]}</span>
          <ul className="flex flex-col gap-1">
            {section.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                <span>{item.label}</span>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
