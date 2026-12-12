import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { authInstance } from '../src/backend/auth/auth-instance';
import { user } from '../src/backend/db/auth-schema';
import { seedAcademicYears } from '../src/backend/db/seed/seed-academic-years';
import { seedOrganisation } from '../src/backend/db/seed/seed-organisation';
import { seedReferenceLists } from '../src/backend/db/seed/seed-reference-lists';
import { prodiTable } from '../src/backend/db/tables/prodi.table';
import { userRoleTable } from '../src/backend/db/tables/user-role.table';

try {
  process.loadEnvFile();
} catch {
  // No .env file present; rely on process.env (e.g. Docker Compose / CI).
}

export async function seedUat(): Promise<void> {
  const { db } = await import('../src/backend/db/client');

  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);

  const prodiCode = process.env.DEFAULT_PRODI_CODE?.trim() || 'SI';
  const [matchedProdi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, prodiCode)).limit(1);
  const [fallbackProdi] = matchedProdi ? [matchedProdi] : await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);

  if (!fallbackProdi) {
    throw new Error('seedUat: no prodi found after seedOrganisation.');
  }

  const adminEmail = process.env.UAT_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.UAT_ADMIN_PASSWORD ?? '';
  const adminName = process.env.UAT_ADMIN_NAME?.trim() || '[Admin Sistem]';
  const mustChangePassword = process.env.UAT_ADMIN_MUST_CHANGE_PASSWORD !== 'false';
  const seedDemo = process.env.SEED_DEMO === 'true';

  if (adminEmail) {
    const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, adminEmail)).limit(1);

    let userId: string;
    if (existing) {
      userId = existing.id;
    } else {
      if (adminPassword.length < 10) {
        throw new Error('seedUat: UAT_ADMIN_PASSWORD must be at least 10 characters when creating the initial Admin Sistem.');
      }
      const created = await authInstance.api.createUser({
        body: {
          email: adminEmail,
          password: adminPassword,
          name: adminName,
          role: 'admin',
        },
      });
      userId = created.user.id;
      await db.update(user).set({ mustChangePassword }).where(eq(user.id, userId));
    }

    await db
      .insert(userRoleTable)
      .values({ userId, prodiId: fallbackProdi.id, role: 'admin_sistem' })
      .onConflictDoNothing({ target: [userRoleTable.userId, userRoleTable.prodiId, userRoleTable.role] });

    console.log(`UAT admin ensured: ${adminEmail} (prodi=${prodiCode}, existing=${Boolean(existing)})`);
  } else if (!seedDemo) {
    const [existingAdmin] = await db
      .select({ userId: userRoleTable.userId })
      .from(userRoleTable)
      .where(eq(userRoleTable.role, 'admin_sistem'))
      .limit(1);

    if (!existingAdmin) {
      throw new Error(
        'seedUat: UAT_ADMIN_EMAIL and UAT_ADMIN_PASSWORD (min 10 chars) are required when no admin_sistem user exists and SEED_DEMO is not "true".',
      );
    }
  }

  if (seedDemo) {
    const { runSeed } = await import('../src/backend/db/seed/run-seed');
    await runSeed(db);
    console.log('SEED_DEMO=true: demo accounts, period, and placeholder data seeded.');
  } else {
    console.log('UAT base seed complete (organisation, academic years, reference lists; no demo data).');
  }
}

async function runDirectly(): Promise<void> {
  try {
    await seedUat();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void runDirectly();
}
