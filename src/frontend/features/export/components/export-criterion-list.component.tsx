import Link from 'next/link';
import { Download } from 'lucide-react';
import type { ExportOverview } from '@backend/features/export/queries/get-export-overview.query';
import { ExportDownloadLink } from '../../../shared/components/lkps/export-download-link.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { Card, CardContent } from '../../../shared/components/ui/card';

/**
 * Per-section breakdown on `/ekspor` (DESIGN §7.9, Phase 16 step 8): Identitas (preview-only;
 * exported as part of the full workbook) followed by Criteria 1–6 with per-criterion and per-table
 * Pratinjau and Ekspor links.
 */
export function ExportCriterionList({ overview }: { overview: ExportOverview }) {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold leading-[22px]">Identitas</h2>
              <StatusBadge status={overview.identitas.overall} />
            </div>
            <Link href={overview.identitas.previewHref} className="text-[13px] text-brand-600 underline underline-offset-2">
              Pratinjau
            </Link>
          </div>

          <p className="text-[13px] text-muted-foreground">Sheet Identitas, Daftar PS, dan Tim Penyusun disertakan otomatis pada ekspor LKPS lengkap.</p>

          <table className="w-full border-collapse text-sm">
            <tbody>
              {overview.identitas.parts.map((part) => (
                <tr key={part.key} className="border-t border-border">
                  <td className="py-2 pr-4">{part.label}</td>
                  <td className="py-2 pr-4">
                    <StatusBadge status={part.status} />
                  </td>
                  <td className="py-2 text-right">
                    <Link href={overview.identitas.previewHref} className="text-[13px] text-brand-600 underline underline-offset-2">
                      Pratinjau
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {overview.criteria.map((criterion) => (
        <Card key={criterion.criterion}>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="text-[15px] font-semibold leading-[22px]">{criterion.label}</h2>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {criterion.completeCount}/{criterion.totalCount} lengkap
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Link href={criterion.previewHref} className="text-[13px] text-brand-600 underline underline-offset-2">
                  Pratinjau
                </Link>
                <ExportDownloadLink
                  href={criterion.exportHref}
                  variant="outline"
                  size="sm"
                  ariaLabel={`Ekspor Kriteria ${criterion.criterion}`}
                >
                  <Download className="size-3.5" aria-hidden />
                  Ekspor Kriteria
                </ExportDownloadLink>
              </div>
            </div>

            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                  <th className="w-20 py-2 font-medium">Kode</th>
                  <th className="py-2 font-medium">Judul Tabel</th>
                  <th className="w-44 py-2 font-medium">Status</th>
                  <th className="w-40 py-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {criterion.tables.map((table) => (
                  <tr key={table.code} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3 font-mono text-[13px] text-muted-foreground">{table.code}</td>
                    <td className="py-2 pr-4">{table.title}</td>
                    <td className="py-2 pr-4">
                      <StatusBadge status={table.status} nihil={table.isNihil} />
                    </td>
                    <td className="py-2 text-right">
                      <span className="inline-flex items-center gap-3">
                        <Link
                          href={table.previewHref}
                          aria-label={`Pratinjau ${table.code}`}
                          className="text-[13px] text-brand-600 underline underline-offset-2"
                        >
                          Pratinjau
                        </Link>
                        <ExportDownloadLink href={table.exportHref} ariaLabel={`Ekspor ${table.code}`}>
                          Ekspor
                        </ExportDownloadLink>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
