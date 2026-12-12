import nodemailer from 'nodemailer';
import { notificationSandbox } from './notification-sandbox';

export type NotificationEmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type EmailDeliveryResult =
  | { ok: true; transport: 'sandbox' | 'smtp' }
  | { ok: false; transport: 'smtp'; error: string };

function shouldUseSandbox(): boolean {
  if (process.env.NOTIFICATION_TRANSPORT === 'sandbox') return true;
  return !process.env.SMTP_HOST?.trim();
}

/**
 * Sends one notification email over SMTP (`nodemailer`) or records it in `notificationSandbox`
 * when sandbox mode is active or SMTP is unconfigured. Never throws: delivery errors are logged
 * and returned so workflow transitions remain unaffected.
 */
export async function sendNotificationEmail(message: NotificationEmailMessage): Promise<EmailDeliveryResult> {
  if (shouldUseSandbox()) {
    notificationSandbox.recordEmail(message);
    return { ok: true, transport: 'sandbox' };
  }

  try {
    const host = process.env.SMTP_HOST!.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true';
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM?.trim() || 'lkps@atmajaya.ac.id';

    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      auth: smtpUser ? { user: smtpUser, pass: smtpPass ?? '' } : undefined,
    });

    await transporter.sendMail({
      from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    return { ok: true, transport: 'smtp' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error('[notifications] email delivery failed:', reason);
    return { ok: false, transport: 'smtp', error: reason };
  }
}
