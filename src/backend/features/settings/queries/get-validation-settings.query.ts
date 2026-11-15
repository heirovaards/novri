import { requireCapability } from '../../../auth/require-capability';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadProdiSetting } from '../lib/load-prodi-setting';

export type EwmpSksRange = { min: number; max: number };

export async function getValidationSettingsQuery(): Promise<EwmpSksRange> {
  await requireCapability('settings.validation');
  const prodiId = await getCurrentProdiId();

  const range = await loadProdiSetting<EwmpSksRange>(prodiId, 'ewmp_sks_range');
  return range ?? { min: 12, max: 16 };
}
