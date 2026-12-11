import { cn } from 'cn';
import { Download, FileArchive, Info } from 'lucide-react';
import type { ExportOverview } from '@backend/features/export/queries/get-export-overview.query';
import { ExportDownloadLink } from '../../../shared/components/lkps/export-download-link.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Badge } from '../../../shared/components/ui/badge';
import { Card, CardContent } from '../../../shared/components/ui/card';

/**
 * Top summary card on `/ekspor` (DESIGN §7.9, Phase 16 step 8): x / 31 completeness progress,
 * status chips, unverified & missing-evidence counts, full `.xlsx` / `.zip` export buttons, and
 * the OI-01 localhost notice.
 */
export function ExportProgressCard({ overview }: { overview: ExportOverview }) {
  const percent = overview.totalTables === 0 ? 0 : Math.round((overview.completeTables / overview.totalTables) * 100);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-[28px] font-bold leading-[34px] tabular-nums">
                {overview.completeTables} / {overview.totalTables}
              </span>
              <span className="text-[14px] text-muted-foreground">tabel resmi lengkap</span>
            </div>

            <div className="h-2 w-full max-w-[320px] overflow-hidden rounded-full bg-neutral-soft">
              <div
                className={cn('h-full rounded-full transition-all', percent === 100 ? 'bg-success' : 'bg-brand-700')}
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="outline" className="border-transparent bg-success-soft text-success-soft-fg">
                {overview.completeTables} lengkap
              </Badge>
              <Badge variant="outline" className="border-transparent bg-warning-soft text-warning-soft-fg">
                {overview.incompleteTables} belum lengkap
              </Badge>
              <span className="text-[13px] text-muted-foreground tabular-nums">
                {overview.unverifiedEntries} entri belum terverifikasi · {overview.missingEvidenceEntries} entri tanpa bukti
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportDownloadLink href="/api/export/lengkap" variant="default">
              <Download className="size-4" aria-hidden />
              Ekspor LKPS Lengkap (.xlsx)
            </ExportDownloadLink>
            <ExportDownloadLink href="/api/export/lengkap-zip" variant="outline">
              <FileArchive className="size-4" aria-hidden />
              Ekspor LKPS + Bukti (.zip)
            </ExportDownloadLink>
          </div>
        </div>

        {overview.isLocalhost ? (
          <Alert>
            <Info className="size-4" aria-hidden />
            <AlertDescription>
              Tautan bukti pada ekspor .xlsx hanya dapat dibuka dari jaringan ini. Gunakan ekspor .zip untuk dikirim ke asesor.
            </AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
