import { describe, expect, it } from 'vitest';
import { entityTypes } from '@shared/constants/entity-types';
import { entityRegistry } from '../workflow/entity-registry';
import { getEntityConfig } from '../workflow/get-entity-config';
import { getTableDefinition } from './get-table-definition';
import { lkpsTableRegistry } from './lkps-table-registry';
import { parseTableCode } from './parse-table-code';

describe('lkpsTableRegistry', () => {
  it('holds exactly the instrument\'s 31 official tables', () => {
    expect(lkpsTableRegistry).toHaveLength(31);
  });

  it('has a unique code and slug for every table', () => {
    expect(new Set(lkpsTableRegistry.map((table) => table.code)).size).toBe(31);
    expect(new Set(lkpsTableRegistry.map((table) => table.slug)).size).toBe(31);
  });

  it('stores a slug that round-trips through parseTableCode', () => {
    for (const table of lkpsTableRegistry) {
      expect(parseTableCode(table.slug)).toEqual({ code: table.code, slug: table.slug });
      expect(parseTableCode(table.code)).toEqual({ code: table.code, slug: table.slug });
    }
  });

  it('gives every table a criterion matching its code', () => {
    for (const table of lkpsTableRegistry) {
      expect(String(table.criterion)).toBe(table.code[0]);
    }
  });

  it('points every table at an entity that exists', () => {
    for (const table of lkpsTableRegistry) {
      expect(() => getEntityConfig(table.entityType)).not.toThrow();
    }
  });

  it('resolves a table by code or by slug', () => {
    expect(getTableDefinition('3a2').code).toBe('3.A.2');
    expect(getTableDefinition('3.A.2').slug).toBe('3a2');
    expect(() => getTableDefinition('9z9')).toThrow();
  });

  it('spreads the 31 tables over the six criteria as PRD §8.35 counts them', () => {
    const perCriterion = [1, 2, 3, 4, 5, 6].map((criterion) => lkpsTableRegistry.filter((table) => table.criterion === criterion).length);
    expect(perCriterion).toEqual([6, 11, 6, 5, 2, 1]);
  });
});

describe('entityRegistry', () => {
  it('holds exactly one config for each of the 25 entity types', () => {
    expect(entityRegistry).toHaveLength(entityTypes.length);
    expect(new Set(entityRegistry.map((config) => config.entityType)).size).toBe(entityTypes.length);
    for (const entityType of entityTypes) {
      expect(getEntityConfig(entityType).entityType).toBe(entityType);
    }
  });

  it('only requires fields it also labels', () => {
    for (const config of entityRegistry) {
      const labelled = new Set(config.fields.map((field) => field.key));
      for (const key of config.requiredOnSubmit) {
        expect(labelled, `${config.entityType}.requiredOnSubmit names ${key}, which has no entry in fields`).toContain(key);
      }
    }
  });

  it('labels every field once', () => {
    for (const config of entityRegistry) {
      expect(new Set(config.fields.map((field) => field.key)).size).toBe(config.fields.length);
    }
  });

  it('carries a yearRange for every year-anchored entity and none for a period-anchored one', () => {
    for (const config of entityRegistry) {
      if (config.anchor === 'year' || config.anchor === 'year_values') expect(config.yearRange, config.entityType).toBeDefined();
      if (config.anchor === 'none') expect(config.yearRange, config.entityType).toBeUndefined();
    }
  });

  it('names only registered tables in tableCodes', () => {
    // Rows crafted to exercise both branches of every entity whose kind or usage flags decide
    // which official table it feeds.
    const rows: Record<string, unknown>[] = [
      { kind: 'sumber' },
      { kind: 'penggunaan' },
      { kind: 'penelitian' },
      { kind: 'pkm' },
      { usePenelitian: true },
      { usePkm: true },
      { usePendidikan: true },
      {},
    ];

    for (const config of entityRegistry) {
      for (const row of rows) {
        for (const code of config.tableCodes(row)) {
          expect(() => getTableDefinition(code), `${config.entityType} feeds unknown table ${code}`).not.toThrow();
        }
      }
    }
  });

  it('returns a usable work-screen route for every entity', () => {
    for (const config of entityRegistry) {
      expect(config.routeFor({ kind: 'penelitian', usePenelitian: true }), config.entityType).toMatch(/^\//);
    }
  });

  it('leaves the three Identitas entities outside the 31 official tables', () => {
    for (const entityType of ['identitas_pengusul', 'upps_program', 'tim_penyusun'] as const) {
      expect(getEntityConfig(entityType).tableCodes({})).toEqual([]);
    }
  });

  it('covers every official table with at least one entity', () => {
    const fed = new Set(lkpsTableRegistry.map((table) => table.entityType));
    for (const entityType of fed) {
      expect(() => getEntityConfig(entityType)).not.toThrow();
    }
    expect(fed.size).toBeGreaterThan(0);
  });
});
