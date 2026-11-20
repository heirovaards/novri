import { revalidatePath } from 'next/cache';
import type { EntityType } from '@shared/types/entity-type.type';
import { getTableDefinition } from '../registry/get-table-definition';
import { getEntityConfig } from './get-entity-config';

/**
 * Step 8 of TRD §3.4: drop the cached pages a saved entry appears on — its own work screen and
 * every official table it feeds.
 *
 * This is the one place in the codebase that calls `revalidatePath`. Everywhere else an action
 * returns its result and the client calls `router.refresh()`, which is what keeps actions
 * testable without mocking `next/cache` (see `biblio/books/codebase_patterns/`). The TRD asks
 * for this call, so it is made — but a missing request scope is tolerated, because `saveEntry`
 * is driven directly from Vitest where there is no request to revalidate against. Only that
 * failure is swallowed; resolving the routes happens outside the guard so a registry bug still
 * surfaces.
 */
export function revalidateTablePaths(entityType: EntityType, row?: unknown): void {
  const config = getEntityConfig(entityType);

  const routes = new Set<string>();
  if (row !== undefined) {
    routes.add(config.routeFor(row));
    for (const code of config.tableCodes(row)) routes.add(getTableDefinition(code).route);
  }

  for (const route of routes) {
    try {
      revalidatePath(route);
    } catch {
      // No request scope: a direct call from a test or a script. Nothing is cached to drop.
    }
  }
}
