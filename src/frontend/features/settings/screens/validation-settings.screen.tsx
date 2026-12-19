import { requireCapability } from '@backend/auth/require-capability';
import { getValidationSettingsQuery } from '@backend/features/settings/queries/get-validation-settings.query';
import { getScoringWeightsQuery } from '@backend/features/settings/queries/get-scoring-weights.query';
import { getNotificationSettingsQuery } from '@backend/features/notifications/queries/get-notification-settings.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { ValidationSettingsForm } from '../components/validation-settings-form.component';
import { ScoringWeightsForm } from '../components/scoring-weights-form.component';
import { NotificationSettingsForm } from '../components/notification-settings-form.component';

export async function ValidationSettingsScreen() {
  await requireCapability('settings.validation');
  const [ewmpRange, scoringWeights, notificationSettings] = await Promise.all([
    getValidationSettingsQuery(),
    getScoringWeightsQuery(),
    getNotificationSettingsQuery(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Validasi" />
      <ValidationSettingsForm initial={ewmpRange} />
      <ScoringWeightsForm initial={scoringWeights} />
      <NotificationSettingsForm initial={notificationSettings} />
    </div>
  );
}
