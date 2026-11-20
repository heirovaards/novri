import { z } from 'zod';

// One value per academic year, keyed by `academic_year.id` — the input shape of every
// `year_values`-anchored entity (TRD §11). `null` means the year was left blank, which is
// distinct from 0. Money travels as an integer number of rupiah (TRD §9.4).
export const yearValuesSchema = z.record(z.uuid(), z.number().int().min(0).nullable());
