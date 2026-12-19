import { getKriteria1ImportSpecs } from './get-kriteria-1-import-specs';
import { getKriteria2ImportSpecs } from './get-kriteria-2-import-specs';
import { getKriteria3ImportSpecs } from './get-kriteria-3-import-specs';
import { getKriteria4ImportSpecs } from './get-kriteria-4-import-specs';
import { getKriteria56ImportSpecs } from './get-kriteria-56-import-specs';
import { getMasterIdentitasImportSpecs } from './get-master-identitas-import-specs';
import type { TableImportSpec } from './table-import-spec.type';

/**
 * Central registry mapping all 41 importable table keys (7 Master Data, 3 Identitas, and all 31
 * official LAM INFOKOM LKPS tables) to their `TableImportSpec`.
 */
export const tableImportRegistry: Map<string, TableImportSpec> = new Map(
  [
    ...getMasterIdentitasImportSpecs(),
    ...getKriteria1ImportSpecs(),
    ...getKriteria2ImportSpecs(),
    ...getKriteria3ImportSpecs(),
    ...getKriteria4ImportSpecs(),
    ...getKriteria56ImportSpecs(),
  ].map((spec) => [spec.key, spec]),
);
