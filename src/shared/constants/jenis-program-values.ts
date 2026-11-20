/**
 * The instrument's five programme kinds (PRD §8.1). Tabel §8.2 reads "select(as 8.1)", so both
 * Identitas Pengusul and Daftar Program Studi di UPPS pick from this one list, and so do their
 * forms.
 */
export const jenisProgramValues = ['Sarjana', 'Sarjana Terapan', 'Magister', 'Doktor', 'Diploma'] as const;

export type JenisProgram = (typeof jenisProgramValues)[number];
