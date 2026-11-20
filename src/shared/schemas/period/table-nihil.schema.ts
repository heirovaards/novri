import { z } from 'zod';

// Marks one official table as having nothing to report (PRD §4.7, D-19). The note is optional
// per FR-08.10; only E and D tables accept the flag, which `setTableNihilAction` checks against
// the table registry rather than the schema.
export const tableNihilSchema = z.object({
  tableCode: z.string().trim().min(1),
  isNihil: z.boolean(),
  note: z.string().trim().max(500).optional(),
});
