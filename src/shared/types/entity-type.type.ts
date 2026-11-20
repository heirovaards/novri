import type { entityTypes } from '@shared/constants/entity-types';

// Derived from the runtime list so a Zod enum over the entities and this union stay identical.
export type EntityType = (typeof entityTypes)[number];
