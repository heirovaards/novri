import { and, eq, inArray } from 'drizzle-orm';
import { appRoutes } from '@shared/constants/app-routes';
import { notificationSettingsSchema, type NotificationSettings } from '@shared/schemas/notifications/notification-settings.schema';
import type { EntityType } from '@shared/types/entity-type.type';
import { user } from '../../../db/auth-schema';
import { db } from '../../../db/client';
import { notificationPreferenceTable } from '../../../db/tables/notification-preference.table';
import { pushSubscriptionTable } from '../../../db/tables/push-subscription.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';
import { userRoleTable } from '../../../db/tables/user-role.table';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { loadProdiSetting } from '../../settings/lib/load-prodi-setting';
import { sendNotificationEmail } from './send-notification-email';
import { sendNotificationPush } from './send-notification-push';

export type WorkflowNotificationEvent =
  | {
      kind: 'submitted';
      prodiId: string;
      entityType: EntityType;
      entityId: string;
      actorUserId: string;
      actorName: string;
      tableLabel?: string;
    }
  | {
      kind: 'returned';
      prodiId: string;
      entityType: EntityType;
      entityId: string;
      ownerDosenId: string | null;
      submittedBy?: string | null;
      actorUserId: string;
      actorName: string;
      note: string;
      tableLabel?: string;
    };

export type WorkflowNotificationSummary = {
  emailsSent: number;
  pushesSent: number;
  skipped: boolean;
};

type Recipient = { id: string; name: string; email: string };

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  emailEnabled: true,
  pushEnabled: true,
  notifyOnSubmitted: true,
  notifyOnReturned: true,
};

async function loadNotificationSettings(prodiId: string): Promise<NotificationSettings> {
  const raw = await loadProdiSetting<unknown>(prodiId, 'notification_delivery');
  const parsed = notificationSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_NOTIFICATION_SETTINGS;
}

function resolveTableLabel(entityType: EntityType, provided?: string): string {
  if (provided?.trim()) return provided.trim();
  const def = lkpsTableRegistry.find((item) => item.entityType === entityType);
  return def ? `Tabel ${def.code} (${def.title})` : entityType;
}

async function resolveRecipients(event: WorkflowNotificationEvent): Promise<Recipient[]> {
  if (event.kind === 'submitted') {
    const rows = await db
      .select({ id: user.id, name: user.name, email: user.email, banned: user.banned })
      .from(userRoleTable)
      .innerJoin(user, eq(userRoleTable.userId, user.id))
      .where(and(eq(userRoleTable.prodiId, event.prodiId), eq(userRoleTable.role, 'kaprodi')));

    return rows
      .filter((row) => !row.banned && row.id !== event.actorUserId)
      .map(({ id, name, email }) => ({ id, name, email }));
  }

  if (event.ownerDosenId) {
    const rows = await db
      .select({ id: user.id, name: user.name, email: user.email, banned: user.banned })
      .from(userDosenTable)
      .innerJoin(user, eq(userDosenTable.userId, user.id))
      .where(eq(userDosenTable.dosenId, event.ownerDosenId));

    return rows
      .filter((row) => !row.banned && row.id !== event.actorUserId)
      .map(({ id, name, email }) => ({ id, name, email }));
  }

  // Prodi-owned rows carry no `ownerDosenId`; notify whoever submitted the entry instead.
  if (event.submittedBy && event.submittedBy !== event.actorUserId) {
    const rows = await db
      .select({ id: user.id, name: user.name, email: user.email, banned: user.banned })
      .from(user)
      .where(eq(user.id, event.submittedBy))
      .limit(1);

    return rows
      .filter((row) => !row.banned)
      .map(({ id, name, email }) => ({ id, name, email }));
  }

  return [];
}

function buildCopy(event: WorkflowNotificationEvent): { title: string; body: string; path: string; tag: string } {
  const tableLabel = resolveTableLabel(event.entityType, event.tableLabel);

  if (event.kind === 'submitted') {
    return {
      title: 'Entri LKPS Menunggu Verifikasi',
      body: `${event.actorName} mengajukan entri pada ${tableLabel} untuk diverifikasi.`,
      path: appRoutes.verifikasi,
      tag: `lkps-submitted-${event.entityId}`,
    };
  }

  return {
    title: 'Entri LKPS Dikembalikan',
    body: `${event.actorName} mengembalikan entri pada ${tableLabel}. Catatan: ${event.note}`,
    path: `${appRoutes.dashboard}#tugas-saya`,
    tag: `lkps-returned-${event.entityId}`,
  };
}

/**
 * Dispatches email and Web Push delivery for committed `submitted` / `returned` workflow events
 * (FR-17.3). Delivery is strictly secondary to live bell counts (`getNotificationCountsQuery`)
 * and never throws: transport or lookup errors are logged and swallowed so workflow commits never
 * fail.
 */
export async function dispatchWorkflowNotification(event: WorkflowNotificationEvent): Promise<WorkflowNotificationSummary> {
  try {
    const settings = await loadNotificationSettings(event.prodiId);
    if (event.kind === 'submitted' && !settings.notifyOnSubmitted) {
      return { emailsSent: 0, pushesSent: 0, skipped: true };
    }
    if (event.kind === 'returned' && !settings.notifyOnReturned) {
      return { emailsSent: 0, pushesSent: 0, skipped: true };
    }
    if (!settings.emailEnabled && !settings.pushEnabled) {
      return { emailsSent: 0, pushesSent: 0, skipped: true };
    }

    const recipients = await resolveRecipients(event);
    if (recipients.length === 0) {
      return { emailsSent: 0, pushesSent: 0, skipped: true };
    }

    const recipientIds = recipients.map((recipient) => recipient.id);
    const prefRows = await db
      .select({
        userId: notificationPreferenceTable.userId,
        emailEnabled: notificationPreferenceTable.emailEnabled,
        pushEnabled: notificationPreferenceTable.pushEnabled,
      })
      .from(notificationPreferenceTable)
      .where(inArray(notificationPreferenceTable.userId, recipientIds));

    const prefsByUser = new Map(prefRows.map((row) => [row.userId, row]));

    const pushCandidateIds = settings.pushEnabled
      ? recipientIds.filter((userId) => prefsByUser.get(userId)?.pushEnabled ?? true)
      : [];

    const subscriptionRows =
      pushCandidateIds.length > 0
        ? await db
            .select({
              id: pushSubscriptionTable.id,
              userId: pushSubscriptionTable.userId,
              endpoint: pushSubscriptionTable.endpoint,
              p256dh: pushSubscriptionTable.p256dh,
              auth: pushSubscriptionTable.auth,
            })
            .from(pushSubscriptionTable)
            .where(inArray(pushSubscriptionTable.userId, pushCandidateIds))
        : [];

    const subsByUser = new Map<string, typeof subscriptionRows>();
    for (const sub of subscriptionRows) {
      const list = subsByUser.get(sub.userId) ?? [];
      list.push(sub);
      subsByUser.set(sub.userId, list);
    }

    const copy = buildCopy(event);
    const baseUrl = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
    const fullUrl = `${baseUrl}${copy.path}`;

    let emailsSent = 0;
    let pushesSent = 0;
    const expiredSubscriptionIds: string[] = [];

    for (const recipient of recipients) {
      const pref = prefsByUser.get(recipient.id);
      const canEmail = settings.emailEnabled && (pref?.emailEnabled ?? true);
      const canPush = settings.pushEnabled && (pref?.pushEnabled ?? true);

      if (canEmail && recipient.email) {
        const result = await sendNotificationEmail({
          to: recipient.email,
          subject: `[LKPS] ${copy.title}`,
          text: `${copy.body}\n\nBuka aplikasi: ${fullUrl}`,
        });
        if (result.ok) emailsSent += 1;
      }

      if (canPush) {
        for (const sub of subsByUser.get(recipient.id) ?? []) {
          const result = await sendNotificationPush(
            { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
            { title: copy.title, body: copy.body, url: copy.path, tag: copy.tag },
          );
          if (result.ok) {
            pushesSent += 1;
          } else if (result.expired) {
            expiredSubscriptionIds.push(sub.id);
          }
        }
      }
    }

    if (expiredSubscriptionIds.length > 0) {
      await db.delete(pushSubscriptionTable).where(inArray(pushSubscriptionTable.id, expiredSubscriptionIds));
    }

    return { emailsSent, pushesSent, skipped: false };
  } catch (error) {
    console.error('[notifications] workflow dispatch failed:', error instanceof Error ? error.message : String(error));
    return { emailsSent: 0, pushesSent: 0, skipped: true };
  }
}
