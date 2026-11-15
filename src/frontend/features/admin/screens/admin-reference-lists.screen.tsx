import { requireCapability } from '@backend/auth/require-capability';
import { listRefOptionsQuery } from '@backend/features/admin/queries/list-ref-options.query';
import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import { refOptionTypeLabels } from '@shared/constants/ref-option-type-labels';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { AdminReferenceListsPanel } from '../components/admin-reference-lists-panel.component';

export async function AdminReferenceListsScreen({ searchParams }: ScreenProps) {
  await requireCapability('refs.manage');
  const params = await searchParams;
  const requestedType = Array.isArray(params.type) ? params.type[0] : params.type;
  const types = Object.keys(refOptionTypeLabels) as RefOptionType[];
  const selectedType = types.includes(requestedType as RefOptionType) ? (requestedType as RefOptionType) : types[0]!;

  const options = await listRefOptionsQuery(selectedType);

  return (
    <div>
      <PageHeader title="Referensi" />
      <AdminReferenceListsPanel types={types} selectedType={selectedType} options={options} />
    </div>
  );
}
