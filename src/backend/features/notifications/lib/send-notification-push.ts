import { sendNotification } from 'web-push';
import { notificationSandbox } from './notification-sandbox';

export type PushDeliveryTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type NotificationPushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
};

export type PushDeliveryResult =
  | { ok: true; transport: 'sandbox' | 'web-push' }
  | { ok: false; transport: 'web-push'; expired: boolean; error: string };

function readVapidConfig(): { subject: string; publicKey: string; privateKey: string } | null {
  if (process.env.NOTIFICATION_TRANSPORT === 'sandbox') return null;
  const subject = process.env.VAPID_SUBJECT?.trim();
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!subject || !publicKey || !privateKey) return null;
  return { subject, publicKey, privateKey };
}

/**
 * Sends one Web Push notification via `web-push` (VAPID) or records it in `notificationSandbox`
 * when sandbox mode is active or VAPID credentials are incomplete. Never throws: expired
 * endpoints (HTTP 404/410) are flagged so the dispatcher can prune stale subscriptions.
 */
export async function sendNotificationPush(
  target: PushDeliveryTarget,
  payload: NotificationPushPayload,
): Promise<PushDeliveryResult> {
  const vapid = readVapidConfig();
  if (!vapid) {
    notificationSandbox.recordPush({
      endpoint: target.endpoint,
      title: payload.title,
      body: payload.body,
      url: payload.url,
      tag: payload.tag,
    });
    return { ok: true, transport: 'sandbox' };
  }

  try {
    await sendNotification(
      {
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth },
      },
      JSON.stringify(payload),
      { vapidDetails: vapid },
    );
    return { ok: true, transport: 'web-push' };
  } catch (error) {
    const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error ? Number((error as { statusCode?: unknown }).statusCode) : null;
    const expired = statusCode === 404 || statusCode === 410;
    const reason = error instanceof Error ? error.message : String(error);
    if (!expired) {
      console.error('[notifications] web push delivery failed:', reason);
    }
    return { ok: false, transport: 'web-push', expired, error: reason };
  }
}
