/**
 * Pages that TRD §5 specifies but that are not built yet, keyed by URL.
 *
 * The catch-all route uses this to tell "planned, not built yet" apart from a genuine 404.
 * Delete a page's entry in the phase that builds it — its real `page.tsx` takes precedence over
 * the catch-all either way, so a stale entry is invisible rather than harmful, but leaving one
 * behind makes this list lie about what is finished.
 */
export type PlannedPage = { title: string; group: string; phase: number; sprint: string };

export const plannedPages: Record<string, PlannedPage> = {
  '/kriteria-5/tata-kelola': { title: 'Tabel 5.1 Tata Kelola', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/sarana-pendidikan': { title: 'Tabel 5.2 Sarana Pendidikan', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/pratinjau': { title: 'Pratinjau Kriteria 5', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },

  '/kriteria-6/visi-misi': { title: 'Tabel 6 Visi Misi', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },
  '/kriteria-6/pratinjau': { title: 'Pratinjau Kriteria 6', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },

  '/ekspor': { title: 'Pratinjau & Ekspor LKPS', group: 'Laporan', phase: 16, sprint: 'S6' },
};
