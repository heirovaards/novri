import { fileURLToPath } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { seedOrganisation } from './seed-organisation';
import { seedAcademicYears } from './seed-academic-years';
import { seedReferenceLists } from './seed-reference-lists';
import { seedUsers } from './seed-users';
import { seedPeriod } from './seed-period';
import { seedDemoData } from './seed-demo-data';
import { seedReferenceVolume } from './seed-reference-volume';

export type SeedOptions = {
  volume?: 'demo' | 'reference';
  baseOnly?: boolean;
};

export async function runSeed(db: NodePgDatabase, options: SeedOptions = {}): Promise<void> {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  await seedUsers(db);
  if (options.baseOnly) return;
  await seedPeriod(db);
  await seedDemoData(db);
  if (options.volume === 'reference') {
    await seedReferenceVolume(db);
  }
}

async function runDirectly() {
  const { db } = await import('../client');
  const baseOnly = process.argv.includes('--base-only');
  const volume = process.argv.includes('--volume=reference') ? 'reference' : 'demo';
  await runSeed(db, { volume, baseOnly });
  console.log(`Seed complete (${baseOnly ? 'baseOnly' : `volume=${volume}`}).`);
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void runDirectly();
}
