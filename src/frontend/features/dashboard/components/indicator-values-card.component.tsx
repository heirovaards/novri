import type { IndicatorValue } from '@backend/features/dashboard/lib/compute-indicator-values';
import { Card, CardContent } from '../../../shared/components/ui/card';

/** DESIGN §7.2's "Nilai Indikator" card (PRD §11): raw values only, no colour, no comparison —
 * values render in the plain foreground colour, never a status tone. */
export function IndicatorValuesCard({ values }: { values: IndicatorValue[] }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div>
          <h2 className="text-[15px] font-semibold leading-[22px]">Nilai Indikator</h2>
          <p className="text-[13px] leading-[19px] text-muted-foreground">Angka mentah dari data terverifikasi · tanpa penilaian</p>
        </div>
        <dl className="flex flex-col gap-2">
          {values.map((value) => (
            <div key={value.label} className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 last:border-0">
              <dt className="text-sm text-muted-foreground">{value.label}</dt>
              <dd className="text-sm font-semibold tabular-nums text-foreground">{value.value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
