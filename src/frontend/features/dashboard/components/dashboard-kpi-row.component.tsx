import Link from 'next/link';
import { CheckCircle2, Send, Undo2, FileWarning, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DashboardKpi, DashboardKpiKey } from '@backend/features/dashboard/queries/get-dashboard-kpis.query';
import { cn } from 'cn';

const ICONS: Record<DashboardKpiKey, LucideIcon> = {
  tabel_lengkap: CheckCircle2,
  menunggu_verifikasi: Send,
  dikembalikan: Undo2,
  bukti_belum_ada: FileWarning,
  peringatan_validasi: TriangleAlert,
};

const TONE_CLASSES: Record<DashboardKpi['tone'], string> = {
  success: 'border-l-success',
  info: 'border-l-info',
  danger: 'border-l-danger',
  warning: 'border-l-warning',
};

/** DESIGN §6.1's `KpiSmallBox`: white card, 4px left border in the tone colour, a 28px/700
 * number, an icon at 40% opacity top-right, the whole card a link. A KPI with no `href` (nothing
 * to route to — every table already complete, or a row-level count of 0) renders as a plain,
 * unlinked card. */
function KpiSmallBox({ kpi }: { kpi: DashboardKpi }) {
  const Icon = ICONS[kpi.key];
  const content = (
    <div className={cn('relative flex flex-col gap-1 rounded-md border border-border border-l-4 bg-card p-4', TONE_CLASSES[kpi.tone])}>
      <Icon aria-hidden className="absolute top-3 right-3 size-5 opacity-40" />
      <span className="text-[13px] leading-[19px] text-muted-foreground">{kpi.label}</span>
      <span className="text-[28px] font-bold leading-[34px]">{kpi.value}</span>
    </div>
  );

  return kpi.href ? (
    <Link href={kpi.href} className="block">
      {content}
    </Link>
  ) : (
    content
  );
}

/** DESIGN §7.2's row of five `KpiSmallBox` (PRD FR-14.1). */
export function DashboardKpiRow({ kpis }: { kpis: DashboardKpi[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {kpis.map((kpi) => (
        <KpiSmallBox key={kpi.key} kpi={kpi} />
      ))}
    </div>
  );
}
