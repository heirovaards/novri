import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { notificationPreferenceTable } from '../../../db/tables/notification-preference.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { pushSubscriptionTable } from '../../../db/tables/push-subscription.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';
import { userRoleTable } from '../../../db/tables/user-role.table';

const { getSessionUser, sendMailMock, sendPushMock } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  sendMailMock: vi.fn(),
  sendPushMock: vi.fn(),
}));

vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));
vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({ sendMail: sendMailMock }),
  },
}));
vi.mock('web-push', () => ({
  sendNotification: sendPushMock,
}));

const { saveEntry } = await import('../../../lkps/workflow/save-entry');
const { returnEntryAction } = await import('../../verification/actions/return-entry.action');
const { submitEntryAction } = await import('../../verification/actions/submit-entry.action');
const { getNotificationCountsQuery } = await import('../queries/get-notification-counts.query');
const { getNotificationSettingsQuery } = await import('../queries/get-notification-settings.query');
const { updateNotificationSettingsAction } = await import('../actions/update-notification-settings.action');
const { getMyNotificationPreferencesQuery } = await import('../queries/get-my-notification-preferences.query');
const { updateMyNotificationPreferencesAction } = await import('../actions/update-my-notification-preferences.action');
const { savePushSubscriptionAction } = await import('../actions/save-push-subscription.action');
const { deletePushSubscriptionAction } = await import('../actions/delete-push-subscription.action');
const { notificationSandbox } = await import('./notification-sandbox');

const db = getTestDb();

const TEST_USER_IDS = {
  kaprodi: 'kaprodi-nd-delivery',
  dtpr: 'dtpr-nd-delivery',
  adminProdi: 'admin-prodi-nd-delivery',
} as const;

const ALL_TEST_USER_IDS = Object.values(TEST_USER_IDS);
const TEST_DOSEN_NIDN = '9000000919';

let prodiId: string;
let tsYearId: string;
let periodId: string;
let dtprDosenId: string;

function makeActor(id: string, name: string, roles: SessionUser['roles'], dosenId: string | null): SessionUser {
  return {
    id,
    name,
    email: `${id}@test.local`,
    roles,
    prodiId,
    dosenId,
    mustChangePassword: false,
  };
}

function validPimpinanValues(unitKerja = 'Prodi Sistem Informasi') {
  return {
    unitKerja,
    namaKetua: '[Nama Ketua Uji]',
    periodeJabatan: '2024–2028',
    pendidikanTerakhir: 'S3',
    jabatanFungsional: 'Lektor Kepala',
    tupoksi: 'Memimpin penyelenggaraan program studi.',
  };
}

async function resetNotificationState(): Promise<void> {
  notificationSandbox.clear();
  await db.delete(notificationPreferenceTable).where(inArray(notificationPreferenceTable.userId, ALL_TEST_USER_IDS));
  await db.delete(pushSubscriptionTable).where(inArray(pushSubscriptionTable.userId, ALL_TEST_USER_IDS));
  await db.delete(prodiSettingTable).where(eq(prodiSettingTable.key, 'notification_delivery'));
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);

  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;

  await createTestUserRow({ id: TEST_USER_IDS.kaprodi, email: 'kaprodi-nd-delivery@test.local', name: 'Kaprodi Uji' });
  await createTestUserRow({ id: TEST_USER_IDS.dtpr, email: 'dtpr-nd-delivery@test.local', name: 'DTPR Uji' });
  await createTestUserRow({ id: TEST_USER_IDS.adminProdi, email: 'admin-prodi-nd-delivery@test.local', name: 'Admin Prodi Uji' });

  await db
    .insert(userRoleTable)
    .values([
      { userId: TEST_USER_IDS.kaprodi, prodiId, role: 'kaprodi' },
      { userId: TEST_USER_IDS.dtpr, prodiId, role: 'dtpr' },
      { userId: TEST_USER_IDS.adminProdi, prodiId, role: 'admin_prodi' },
    ])
    .onConflictDoNothing();

  const [dosen] = await db
    .insert(dosenTable)
    .values({ prodiId, nidn: TEST_DOSEN_NIDN, nama: '[Dosen ND Delivery]' })
    .returning({ id: dosenTable.id });
  dtprDosenId = dosen!.id;

  await db.insert(userDosenTable).values({ userId: TEST_USER_IDS.dtpr, dosenId: dtprDosenId }).onConflictDoNothing();
});

beforeEach(async () => {
  process.env.NOTIFICATION_TRANSPORT = 'sandbox';
  delete process.env.SMTP_HOST;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  sendMailMock.mockReset();
  sendPushMock.mockReset();

  await resetNotificationState();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: TEST_USER_IDS.kaprodi })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
});

afterAll(async () => {
  await resetNotificationState();
  await db.delete(userDosenTable).where(inArray(userDosenTable.userId, ALL_TEST_USER_IDS));
  await db.delete(userRoleTable).where(inArray(userRoleTable.userId, ALL_TEST_USER_IDS));
  await db.delete(dosenTable).where(eq(dosenTable.nidn, TEST_DOSEN_NIDN));
});

describe('workflow notification delivery', () => {
  it('dispatches sandbox email and push to Kaprodi when saveEntry submits an entry, without altering live bell counts', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);
    const adminProdi = makeActor(TEST_USER_IDS.adminProdi, 'Admin Prodi Uji', ['admin_prodi'], null);

    getSessionUser.mockResolvedValue(kaprodi);
    const subRes = await savePushSubscriptionAction({
      endpoint: 'https://push.example.test/sub/kaprodi-1',
      keys: { p256dh: 'p256dh-kaprodi', auth: 'auth-kaprodi' },
      userAgent: 'Vitest',
    });
    expect(subRes.ok).toBe(true);

    const saved = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Submit Via Save'), periodId },
    });
    expect(saved.status).toBe('submitted');

    const emails = notificationSandbox.getEmails().filter((email) => email.to === 'kaprodi-nd-delivery@test.local');
    expect(emails).toHaveLength(1);
    expect(emails[0]!.subject).toContain('Menunggu Verifikasi');
    expect(emails[0]!.text).toContain('Admin Prodi Uji');
    expect(emails[0]!.text).toContain('/verifikasi');

    const pushes = notificationSandbox.getPushes().filter((push) => push.endpoint === 'https://push.example.test/sub/kaprodi-1');
    expect(pushes).toHaveLength(1);
    expect(pushes[0]!.url).toBe('/verifikasi');

    getSessionUser.mockResolvedValue(kaprodi);
    expect(await getNotificationCountsQuery()).toEqual({ count: 1, href: '/verifikasi' });
  });

  it('does not notify when Kaprodi self-submits (D-12 transitions directly to verified)', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);

    const saved = await saveEntry({
      user: kaprodi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Self Verified'), periodId },
    });
    expect(saved.status).toBe('verified');
    expect(notificationSandbox.getEmails()).toHaveLength(0);
    expect(notificationSandbox.getPushes()).toHaveLength(0);
  });

  it('dispatches sandbox email to Kaprodi when submitEntryAction submits an existing draft', async () => {
    const adminProdi = makeActor(TEST_USER_IDS.adminProdi, 'Admin Prodi Uji', ['admin_prodi'], null);

    const draft = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'draft',
      values: { ...validPimpinanValues('Unit Draft Then Submit'), periodId },
    });
    expect(draft.status).toBe('draft');
    expect(notificationSandbox.getEmails()).toHaveLength(0);

    getSessionUser.mockResolvedValue(adminProdi);
    const submitted = await submitEntryAction({
      entityType: 'pimpinan_unit',
      id: draft.id,
      rowVersion: draft.rowVersion,
    });
    expect(submitted.ok).toBe(true);
    const kaprodiEmails = notificationSandbox.getEmails().filter((email) => email.to === 'kaprodi-nd-delivery@test.local');
    expect(kaprodiEmails).toHaveLength(1);
  });

  it('dispatches email and push to entry owner when returnEntryAction returns a dosen-owned entry', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);
    const dtpr = makeActor(TEST_USER_IDS.dtpr, 'DTPR Uji', ['dtpr'], dtprDosenId);

    getSessionUser.mockResolvedValue(dtpr);
    await savePushSubscriptionAction({
      endpoint: 'https://push.example.test/sub/dtpr-1',
      keys: { p256dh: 'p256dh-dtpr', auth: 'auth-dtpr' },
    });

    const [entry] = await db
      .insert(pengembanganDtprTable)
      .values({
        prodiId,
        ownerDosenId: dtprDosenId,
        dosenId: dtprDosenId,
        academicYearId: tsYearId,
        status: 'submitted',
        submittedBy: TEST_USER_IDS.dtpr,
      })
      .returning({ id: pengembanganDtprTable.id, rowVersion: pengembanganDtprTable.rowVersion });

    getSessionUser.mockResolvedValue(kaprodi);
    const note = 'Mohon lengkapi sertifikat kegiatan pengembangan DTPR.';
    const returned = await returnEntryAction({
      entityType: 'pengembangan_dtpr',
      id: entry!.id,
      rowVersion: entry!.rowVersion,
      note,
    });
    expect(returned.ok).toBe(true);

    const emails = notificationSandbox.getEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]!.to).toBe('dtpr-nd-delivery@test.local');
    expect(emails[0]!.subject).toContain('Dikembalikan');
    expect(emails[0]!.text).toContain(note);

    const pushes = notificationSandbox.getPushes();
    expect(pushes).toHaveLength(1);
    expect(pushes[0]!.endpoint).toBe('https://push.example.test/sub/dtpr-1');
    expect(pushes[0]!.url).toBe('/dashboard#tugas-saya');

    getSessionUser.mockResolvedValue(dtpr);
    expect(await getNotificationCountsQuery()).toEqual({ count: 1, href: '/dashboard#tugas-saya' });
  });

  it('falls back to submittedBy when returnEntryAction returns a prodi-owned entry with null ownerDosenId', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);
    const adminProdi = makeActor(TEST_USER_IDS.adminProdi, 'Admin Prodi Uji', ['admin_prodi'], null);

    const submitted = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Prodi Owned'), periodId },
    });
    notificationSandbox.clear();

    getSessionUser.mockResolvedValue(kaprodi);
    const returned = await returnEntryAction({
      entityType: 'pimpinan_unit',
      id: submitted.id,
      rowVersion: submitted.rowVersion,
      note: 'Perbaiki periode jabatan pada tabel pimpinan unit.',
    });
    expect(returned.ok).toBe(true);

    const emails = notificationSandbox.getEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]!.to).toBe('admin-prodi-nd-delivery@test.local');
    expect(emails[0]!.text).toContain('Perbaiki periode jabatan');
  });

  it('respects prodi-level settings, per-user preferences, and push subscription removal', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);
    const adminProdi = makeActor(TEST_USER_IDS.adminProdi, 'Admin Prodi Uji', ['admin_prodi'], null);

    // Non-Kaprodi cannot update prodi notification settings.
    getSessionUser.mockResolvedValue(adminProdi);
    const forbidden = await updateNotificationSettingsAction({
      emailEnabled: false,
      pushEnabled: false,
      notifyOnSubmitted: false,
      notifyOnReturned: false,
    });
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.code).toBe('FORBIDDEN');

    // Kaprodi updates prodi settings to disable notifyOnSubmitted.
    getSessionUser.mockResolvedValue(kaprodi);
    const updatedProdi = await updateNotificationSettingsAction({
      emailEnabled: true,
      pushEnabled: true,
      notifyOnSubmitted: false,
      notifyOnReturned: true,
    });
    expect(updatedProdi.ok).toBe(true);
    expect(await getNotificationSettingsQuery()).toEqual({
      emailEnabled: true,
      pushEnabled: true,
      notifyOnSubmitted: false,
      notifyOnReturned: true,
    });

    await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Suppressed By Prodi'), periodId },
    });
    expect(notificationSandbox.getEmails()).toHaveLength(0);

    // Re-enable prodi submitted notifications, then have Kaprodi opt out of email but keep push.
    await updateNotificationSettingsAction({
      emailEnabled: true,
      pushEnabled: true,
      notifyOnSubmitted: true,
      notifyOnReturned: true,
    });
    await savePushSubscriptionAction({
      endpoint: 'https://push.example.test/sub/kaprodi-pref',
      keys: { p256dh: 'p256dh-pref', auth: 'auth-pref' },
    });
    const prefUpdate = await updateMyNotificationPreferencesAction({ emailEnabled: false, pushEnabled: true });
    expect(prefUpdate.ok).toBe(true);

    const myPrefs = await getMyNotificationPreferencesQuery();
    expect(myPrefs.emailEnabled).toBe(false);
    expect(myPrefs.pushEnabled).toBe(true);
    expect(myPrefs.subscriptionCount).toBe(1);
    expect(myPrefs.pushTransportMode).toBe('sandbox');

    await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Push Only'), periodId },
    });
    expect(notificationSandbox.getEmails().filter((email) => email.to === 'kaprodi-nd-delivery@test.local')).toHaveLength(0);
    expect(notificationSandbox.getPushes().filter((push) => push.endpoint === 'https://push.example.test/sub/kaprodi-pref')).toHaveLength(1);

    // Removing subscription suppresses push too.
    notificationSandbox.clear();
    const removed = await deletePushSubscriptionAction({ endpoint: 'https://push.example.test/sub/kaprodi-pref' });
    expect(removed.ok).toBe(true);
    expect((await getMyNotificationPreferencesQuery()).subscriptionCount).toBe(0);

    await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit No Sub'), periodId },
    });
    expect(notificationSandbox.getPushes().filter((push) => push.endpoint === 'https://push.example.test/sub/kaprodi-pref')).toHaveLength(0);
  });

  it('never fails workflow transitions when SMTP or Web Push throws, and prunes expired 410 subscriptions', async () => {
    const kaprodi = makeActor(TEST_USER_IDS.kaprodi, 'Kaprodi Uji', ['kaprodi'], null);
    const adminProdi = makeActor(TEST_USER_IDS.adminProdi, 'Admin Prodi Uji', ['admin_prodi'], null);

    getSessionUser.mockResolvedValue(kaprodi);
    await savePushSubscriptionAction({
      endpoint: 'https://push.example.test/sub/expired-410',
      keys: { p256dh: 'p256dh-exp', auth: 'auth-exp' },
    });

    process.env.NOTIFICATION_TRANSPORT = 'live';
    process.env.SMTP_HOST = 'smtp.test.invalid';
    process.env.VAPID_SUBJECT = 'mailto:lkps@atmajaya.ac.id';
    process.env.VAPID_PUBLIC_KEY = 'test-public-key';
    process.env.VAPID_PRIVATE_KEY = 'test-private-key';

    sendMailMock.mockRejectedValue(new Error('SMTP connection refused'));
    sendPushMock.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }));

    const saved = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { ...validPimpinanValues('Unit Resilient Submit'), periodId },
    });

    expect(saved.status).toBe('submitted');
    expect(
      sendMailMock.mock.calls.some(
        (call) => (call[0] as { to?: string } | undefined)?.to === 'kaprodi-nd-delivery@test.local',
      ),
    ).toBe(true);
    expect(sendPushMock).toHaveBeenCalledTimes(1);

    const remaining = await db
      .select({ id: pushSubscriptionTable.id })
      .from(pushSubscriptionTable)
      .where(eq(pushSubscriptionTable.userId, TEST_USER_IDS.kaprodi));
    expect(remaining).toHaveLength(0);
  });
});
