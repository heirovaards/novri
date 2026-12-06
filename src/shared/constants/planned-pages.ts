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
  '/ekspor': { title: 'Pratinjau & Ekspor LKPS', group: 'Laporan', phase: 16, sprint: 'S6' },
};
