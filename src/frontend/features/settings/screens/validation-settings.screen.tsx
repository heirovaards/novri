import { requireCapability } from '@backend/auth/require-capability';
import { getValidationSettingsQuery } from '@backend/features/settings/queries/get-validation-settings.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { ValidationSettingsForm } from '../components/validation-settings-form.component';

export async function ValidationSettingsScreen() {
  await requireCapability('settings.validation');
  const initial = await getValidationSettingsQuery();

  return (
    <div>
      <PageHeader title="Validasi" />
      <ValidationSettingsForm initial={initial} />
    </div>
  );
}
