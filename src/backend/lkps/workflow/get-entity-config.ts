import type { EntityType } from '@shared/types/entity-type.type';
import { DomainError } from '../../shared/domain-error';
import { entityRegistry } from './entity-registry';
import type { EntityConfig } from './entity-registry';

/**
 * The first line of every generic workflow path. Throws rather than returning undefined: the
 * registry covers all 25 entities of `EntityType`, so a miss is a registry bug.
 */
export function getEntityConfig(entityType: EntityType): EntityConfig {
  const config = entityRegistry.find((entry) => entry.entityType === entityType);
  if (!config) throw new DomainError('UNEXPECTED', `Entitas ${entityType} tidak terdaftar.`);
  return config;
}
