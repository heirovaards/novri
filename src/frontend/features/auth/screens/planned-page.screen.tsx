import { notFound } from 'next/navigation';
import { plannedPages } from '@shared/constants/planned-pages';
import { UnderConstructionScreen } from './under-construction.screen';

/**
 * Catches any URL inside the app shell that has no page yet. A route TRD §5 plans but no phase
 * has built shows "sedang dibangun"; anything else is a real 404. A phase that builds one of
 * these adds its own `page.tsx`, which Next prefers over this catch-all.
 */
export async function PlannedPageScreen({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = plannedPages[`/${slug.join('/')}`];
  if (!page) notFound();

  return <UnderConstructionScreen page={page} />;
}
