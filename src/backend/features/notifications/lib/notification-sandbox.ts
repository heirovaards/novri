export type SandboxEmailRecord = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  sentAt: string;
};

export type SandboxPushRecord = {
  endpoint: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
  sentAt: string;
};

const emails: SandboxEmailRecord[] = [];
const pushes: SandboxPushRecord[] = [];

/**
 * In-memory delivery sink used whenever `NOTIFICATION_TRANSPORT=sandbox` or the corresponding
 * SMTP/VAPID environment variables are unset (TRD §7.17). Keeps local development and tests
 * observable without external network calls.
 */
export const notificationSandbox = {
  recordEmail(record: Omit<SandboxEmailRecord, 'sentAt'>): SandboxEmailRecord {
    const stored: SandboxEmailRecord = { ...record, sentAt: new Date().toISOString() };
    emails.push(stored);
    return stored;
  },
  recordPush(record: Omit<SandboxPushRecord, 'sentAt'>): SandboxPushRecord {
    const stored: SandboxPushRecord = { ...record, sentAt: new Date().toISOString() };
    pushes.push(stored);
    return stored;
  },
  getEmails(): readonly SandboxEmailRecord[] {
    return [...emails];
  },
  getPushes(): readonly SandboxPushRecord[] {
    return [...pushes];
  },
  clear(): void {
    emails.length = 0;
    pushes.length = 0;
  },
};
