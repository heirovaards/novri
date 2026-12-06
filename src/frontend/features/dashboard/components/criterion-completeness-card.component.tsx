import Link from 'next/link';
import { cn } from 'cn';
import type { CompletenessRow } from '@backend/features/dashboard/queries/get-criterion-completeness.query';
import { Card, CardContent } from '../../../shared/components/ui/card';

/** DESIGN §7.2's "Kelengkapan per Kriteria" card: rows Identitas, 1 to 6; Bagian, Tabel ("4/6"),
 * a 6px progress bar (success fill at 100%, brand-700 otherwise), "Buka" link. */
export function CriterionCompletenessCard({ rows }: { rows: CompletenessRow[] }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <h2 className="mb-2 text-[15px] font-semibold leading-[22px]">Kelengkapan per Kriteria</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
              <th className="py-2 font-medium">Bagian</th>
              <th className="py-2 font-medium">Tabel</th>
              <th className="py-2 font-medium">Progress</th>
              <th className="py-2 text-right font-medium">&nbsp;</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-border last:border-0">
                <td className="py-2 pr-4">{row.label}</td>
                <td className="py-2 pr-4 tabular-nums">
                  {row.complete}/{row.total}
                </td>
                <td className="py-2 pr-4">
                  <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-neutral-soft">
                    <div className={cn('h-full rounded-full', row.percent === 100 ? 'bg-success' : 'bg-brand-700')} style={{ width: `${row.percent}%` }} />
                  </div>
                </td>
                <td className="py-2 text-right">
                  <Link href={row.href} className="text-[13px] text-brand-600 underline underline-offset-2">
                    Buka
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
