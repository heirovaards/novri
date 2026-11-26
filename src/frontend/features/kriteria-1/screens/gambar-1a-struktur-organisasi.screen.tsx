import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getPeriodAttachmentQuery } from '@backend/features/period/queries/get-period-attachment.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { Card, CardContent } from '../../../shared/components/ui/card';
import { PeriodAttachmentUploader } from '../../period/components/period-attachment-uploader.component';

/** See `pimpinan-unit-panel.component.tsx` for why this list is hardcoded rather than read from `appRoutes`. */
const KRITERIA_1_TABLES: CriterionTab[] = [
  { code: 'Gambar 1.A', href: '/kriteria-1/struktur-organisasi' },
  { code: '1.A.1', href: '/kriteria-1/pimpinan-unit' },
  { code: '1.A.2', href: '/kriteria-1/sumber-dana' },
  { code: '1.A.3', href: '/kriteria-1/penggunaan-dana' },
  { code: '1.A.4', href: '/kriteria-1/ewmp' },
  { code: '1.A.5', href: '/kriteria-1/kualifikasi-tendik' },
  { code: '1.B', href: '/kriteria-1/unit-spmi' },
  { code: 'Pratinjau', href: '/kriteria-1/pratinjau' },
];

/**
 * Gambar 1.A Struktur Organisasi UPPS dan PS (PRD §8.4): a bare period attachment, kind
 * `org_chart`. Not one of the 31 tables and not in `entityRegistry` — no workflow status, no
 * entry sheet, just the current file and `PeriodAttachmentUploader`'s upload/replace/remove.
 */
export async function Gambar1aStrukturOrganisasiScreen() {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const file = await getPeriodAttachmentQuery('org_chart');
  const readOnly = period.status === 'locked';
  const isImage = file?.mime.startsWith('image/') ?? false;

  return (
    <div>
      <PageHeader breadcrumb="Gambar 1.A" title="Struktur Organisasi UPPS dan PS" />
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="Gambar 1.A" />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      <Card>
        <CardContent className="flex flex-col gap-4">
          {isImage && file ? (
            // eslint-disable-next-line @next/next/no-img-element -- the file is user-uploaded content served from our own API route, not a build-time asset.
            <img src={`/api/files/${file.id}`} alt="Struktur Organisasi UPPS dan PS" className="max-h-[480px] w-auto rounded-md border border-border object-contain" />
          ) : null}
          <PeriodAttachmentUploader kind="org_chart" file={file} readOnly={readOnly} />
        </CardContent>
      </Card>
    </div>
  );
}
