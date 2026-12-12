import Link from 'next/link';
import { Calculator, Info } from 'lucide-react';
import { cn } from 'cn';
import type { AccreditationScoreResult } from '@shared/types/accreditation-score.type';
import { Badge } from '../../../shared/components/ui/badge';
import { Card, CardContent } from '../../../shared/components/ui/card';

function formatId(value: number, decimals = 2): string {
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatWeight(weight: number): string {
  return Number.isInteger(weight) ? `${weight}%` : `${formatId(weight, 2)}%`;
}

/**
 * Separately-labelled internal accreditation scoring card (PRD §11 + D-20, DESIGN §7.2).
 *
 * Visually and textually distinct from `IndicatorValuesCard` (which renders plain, uncoloured raw
 * indicator numbers): uses a navy top accent border, `[CONFIRM]` internal-estimate badge and
 * disclaimer, a `/ 400` summary band, and inline traceable raw inputs under every criterion.
 */
export function AccreditationScoreCard({
  score,
  canConfigureWeights = false,
}: {
  score: AccreditationScoreResult;
  canConfigureWeights?: boolean;
}) {
  return (
    <Card className="border-t-2 border-t-brand-600">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator aria-hidden className="size-4 text-brand-600" />
              <h2 className="text-[15px] font-semibold leading-[22px] text-foreground">
                Estimasi Skor Akreditasi (Internal)
              </h2>
              <Badge variant="outline" className="border-warning/40 bg-warning-soft text-warning-soft-fg">
                Estimasi Internal · [CONFIRM]
              </Badge>
            </div>
            <p className="text-[13px] leading-[19px] text-muted-foreground">
              Simulasi bobot 6 kriteria (skala 0–4) dari data LKPS terverifikasi · terpisah dari Nilai Indikator mentah
            </p>
          </div>

          <div className="rounded-md border border-brand-100 bg-info-soft/60 px-4 py-2.5 text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-info-soft-fg">Skor Tertimbang</p>
            <p className="text-2xl font-bold leading-tight tabular-nums text-brand-700">
              {formatId(score.totalScore)}{' '}
              <span className="text-sm font-medium text-muted-foreground">/ {score.maxScore}</span>
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">
              Skala 0–4: {formatId(score.averageScore)} / 4,00
            </p>
          </div>
        </div>

        <div
          role="note"
          className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-warning/30 bg-warning-soft/50 px-3 py-2 text-xs text-warning-soft-fg"
        >
          <div className="flex items-start gap-2">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <p>
              <strong>[CONFIRM]</strong> Rubrik dan bobot ini adalah simulasi internal prodi — bukan peringkat atau
              keputusan resmi LAM INFOKOM.{' '}
              {score.usingDefaultWeights
                ? 'Saat ini menggunakan bobot bawaan [CONFIRM] (total 100%).'
                : 'Saat ini menggunakan bobot khusus yang disimpan Kaprodi.'}
            </p>
          </div>
          {canConfigureWeights ? (
            <Link
              href="/pengaturan/validasi"
              className="shrink-0 font-medium text-brand-700 underline underline-offset-2"
            >
              Atur bobot kriteria
            </Link>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {score.criteria.map((item) => {
            const fillPercent = Math.min(100, Math.max(0, (item.score / 4) * 100));
            return (
              <div
                key={item.criterion}
                className="flex flex-col gap-2 rounded-md border border-border bg-background/40 p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-foreground">{item.label}</h3>
                    <Badge variant="secondary" className="text-[11px] tabular-nums">
                      Bobot {formatWeight(item.weight)}
                    </Badge>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-sm font-semibold text-brand-700">{formatId(item.score)}</span>
                    <span className="text-xs text-muted-foreground"> / 4,00</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-soft">
                    <div
                      className={cn('h-full rounded-full', item.score >= 4 ? 'bg-success' : 'bg-brand-600')}
                      style={{ width: `${fillPercent}%` }}
                    />
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatId(item.weightedScore)} / {formatId(item.maxWeightedScore)}
                  </span>
                </div>

                <dl className="flex flex-col gap-1 border-t border-border/70 pt-2">
                  {item.rawInputs.map((raw) => (
                    <div key={raw.label} className="flex items-baseline justify-between gap-3 text-xs">
                      <dt className="text-muted-foreground">
                        {raw.label}{' '}
                        <span className="text-[11px] text-muted-foreground">({raw.source})</span>
                      </dt>
                      <dd className="shrink-0 font-medium tabular-nums text-foreground">{raw.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
