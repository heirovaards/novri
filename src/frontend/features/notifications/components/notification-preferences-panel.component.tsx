'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BellOff, BellRing, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { notificationPreferenceSchema, type NotificationPreferenceInput } from '@shared/schemas/notifications/notification-preference.schema';
import type { MyNotificationPreferences } from '@backend/features/notifications/queries/get-my-notification-preferences.query';
import { updateMyNotificationPreferencesAction } from '@backend/features/notifications/actions/update-my-notification-preferences.action';
import { savePushSubscriptionAction } from '@backend/features/notifications/actions/save-push-subscription.action';
import { deletePushSubscriptionAction } from '@backend/features/notifications/actions/delete-push-subscription.action';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Badge } from '../../../shared/components/ui/badge';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Label } from '../../../shared/components/ui/label';
import { Switch } from '../../../shared/components/ui/switch';

function subscribeNoop(): () => void {
  return () => {};
}

function getBrowserPushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!getBrowserPushSupported()) return 'unsupported';
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function NotificationPreferencesPanel({ initial }: { initial: MyNotificationPreferences }) {
  const router = useRouter();
  const form = useForm<NotificationPreferenceInput>({
    resolver: zodResolver(notificationPreferenceSchema),
    defaultValues: {
      emailEnabled: initial.emailEnabled,
      pushEnabled: initial.pushEnabled,
    },
  });

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: updateMyNotificationPreferencesAction,
    successMessage: 'Preferensi notifikasi disimpan.',
    onSuccess: (saved) => {
      form.reset(saved);
      router.refresh();
    },
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  const browserSupported = useSyncExternalStore(subscribeNoop, getBrowserPushSupported, () => null);
  const initialPermission = useSyncExternalStore(
    subscribeNoop,
    getBrowserNotificationPermission,
    () => 'default' as const,
  );
  const [permissionOverride, setPermissionOverride] = useState<NotificationPermission | null>(null);
  const permissionState = permissionOverride ?? initialPermission;
  const [activeEndpoint, setActiveEndpoint] = useState<string | null>(null);
  const [subscriptionCount, setSubscriptionCount] = useState(initial.subscriptionCount);
  const [isPushBusy, setIsPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  useEffect(() => {
    if (browserSupported !== true) return;
    let cancelled = false;

    void (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = await registration?.pushManager.getSubscription();
        if (!cancelled && sub && initial.subscribedEndpoints.includes(sub.endpoint)) {
          setActiveEndpoint(sub.endpoint);
        }
      } catch {
        // Ignore inspection failures on restricted contexts (e.g. headless or insecure origin).
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [browserSupported, initial.subscribedEndpoints]);

  async function handleSubscribePush() {
    setPushError(null);
    if (!browserSupported) {
      setPushError('Browser ini tidak mendukung Web Push.');
      return;
    }
    if (!initial.vapidPublicKey) {
      setPushError('Kunci VAPID publik belum dikonfigurasi pada server.');
      return;
    }

    setIsPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setPermissionOverride(permission);
      if (permission !== 'granted') {
        const msg = 'Izin notifikasi browser belum diberikan.';
        setPushError(msg);
        toast.error(msg);
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(initial.vapidPublicKey),
        }));

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        const msg = 'Data langganan push dari browser tidak lengkap.';
        setPushError(msg);
        toast.error(msg);
        return;
      }

      const result = await savePushSubscriptionAction({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        userAgent: navigator.userAgent,
      });

      if (!result.ok) {
        setPushError(result.message);
        toast.error(result.message);
        return;
      }

      setActiveEndpoint(result.data.endpoint);
      setSubscriptionCount((count) => (activeEndpoint ? count : count + 1));
      toast.success('Notifikasi push diaktifkan untuk perangkat ini.');
      router.refresh();
    } catch {
      const msg = 'Gagal mengaktifkan notifikasi push pada perangkat ini.';
      setPushError(msg);
      toast.error(msg);
    } finally {
      setIsPushBusy(false);
    }
  }

  async function handleUnsubscribePush() {
    setPushError(null);
    setIsPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      const subscription = await registration?.pushManager.getSubscription();
      const endpointToDelete = subscription?.endpoint ?? activeEndpoint;

      if (subscription) {
        await subscription.unsubscribe();
      }

      if (endpointToDelete) {
        const result = await deletePushSubscriptionAction({ endpoint: endpointToDelete });
        if (!result.ok) {
          setPushError(result.message);
          toast.error(result.message);
          return;
        }
      }

      setActiveEndpoint(null);
      setSubscriptionCount((count) => Math.max(0, count - 1));
      toast.success('Langganan push pada perangkat ini dinonaktifkan.');
      router.refresh();
    } catch {
      const msg = 'Gagal menonaktifkan langganan push pada perangkat ini.';
      setPushError(msg);
      toast.error(msg);
    } finally {
      setIsPushBusy(false);
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold leading-none">Saluran Notifikasi Pribadi</h2>
            </CardTitle>
            <CardDescription>
              Atur apakah akun Anda menerima salinan notifikasi workflow melalui email atau push browser. Lonceng notifikasi di bilah atas selalu aktif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="flex flex-col gap-4">
              {errorMessage ? (
                <Alert variant="danger">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-col divide-y divide-border">
                <Controller
                  control={form.control}
                  name="emailEnabled"
                  render={({ field }) => (
                    <div className="flex items-start justify-between gap-4 py-3 first:pt-0">
                      <div className="flex flex-col gap-1">
                        <Label htmlFor="pref-email-enabled" className="cursor-pointer text-sm font-medium">
                          Notifikasi Email
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Terima pemberitahuan email saat entri diajukan ke Anda atau dikembalikan untuk diperbaiki.
                        </p>
                        {!initial.prodiEmailEnabled ? (
                          <p className="text-xs text-warning-soft-fg">
                            Pengiriman email sedang dinonaktifkan oleh Kaprodi di tingkat prodi.
                          </p>
                        ) : null}
                      </div>
                      <Switch
                        id="pref-email-enabled"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={isSubmitting}
                      />
                    </div>
                  )}
                />

                <Controller
                  control={form.control}
                  name="pushEnabled"
                  render={({ field }) => (
                    <div className="flex items-start justify-between gap-4 py-3 last:pb-0">
                      <div className="flex flex-col gap-1">
                        <Label htmlFor="pref-push-enabled" className="cursor-pointer text-sm font-medium">
                          Notifikasi Push Browser
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Terima notifikasi instan di browser perangkat yang telah berlangganan.
                        </p>
                        {!initial.prodiPushEnabled ? (
                          <p className="text-xs text-warning-soft-fg">
                            Pengiriman push browser sedang dinonaktifkan oleh Kaprodi di tingkat prodi.
                          </p>
                        ) : null}
                      </div>
                      <Switch
                        id="pref-push-enabled"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={isSubmitting}
                      />
                    </div>
                  )}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                  Simpan Preferensi
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <h2 className="text-base font-semibold leading-none">Langganan Web Push Perangkat Ini</h2>
              </CardTitle>
              <Badge variant="outline">
                {initial.pushTransportMode === 'live' ? 'Mode Langsung' : 'Mode Sandbox'}
              </Badge>
            </div>
            <CardDescription>
              Daftarkan browser ini menggunakan service worker <code className="font-mono text-xs">/sw.js</code> agar dapat menerima notifikasi push.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {pushError ? (
              <Alert variant="danger">
                <AlertDescription>{pushError}</AlertDescription>
              </Alert>
            ) : null}

            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between border-b border-border py-1.5">
                <dt className="text-muted-foreground">Perangkat terdaftar pada akun Anda</dt>
                <dd className="font-semibold tabular-nums">{subscriptionCount} perangkat</dd>
              </div>
              <div className="flex items-center justify-between border-b border-border py-1.5">
                <dt className="text-muted-foreground">Status perangkat ini</dt>
                <dd className="font-medium">{activeEndpoint ? 'Terdaftar' : 'Belum terdaftar'}</dd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <dt className="text-muted-foreground">Izin notifikasi browser</dt>
                <dd className="font-medium">
                  {permissionState === 'granted'
                    ? 'Diizinkan'
                    : permissionState === 'denied'
                      ? 'Ditolak'
                      : permissionState === 'unsupported'
                        ? 'Tidak didukung'
                        : 'Belum diminta'}
                </dd>
              </div>
            </dl>

            {browserSupported === false ? (
              <p className="text-xs text-muted-foreground">
                Browser atau konteks saat ini tidak mendukung Service Worker dan Web Push API.
              </p>
            ) : !initial.vapidPublicKey ? (
              <p className="text-xs text-muted-foreground">
                Kunci VAPID publik belum dikonfigurasi pada server (berjalan dalam mode sandbox). Pendaftaran perangkat akan tersedia setelah kunci VAPID dipasang.
              </p>
            ) : permissionState === 'denied' ? (
              <p className="text-xs text-muted-foreground">
                Izin notifikasi diblokir pada pengaturan browser Anda. Ubah izin situs ini menjadi Izinkan untuk mengaktifkan Web Push.
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              {activeEndpoint ? (
                <Button type="button" variant="outline" onClick={handleUnsubscribePush} disabled={isPushBusy}>
                  {isPushBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <BellOff aria-hidden className="size-4" />}
                  Nonaktifkan Push di Perangkat Ini
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSubscribePush}
                  disabled={isPushBusy || browserSupported !== true || !initial.vapidPublicKey || permissionState === 'denied'}
                >
                  {isPushBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <BellRing aria-hidden className="size-4" />}
                  Aktifkan Push di Perangkat Ini
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={guard.isPrompting}
        onOpenChange={(open) => !open && guard.keepEditing()}
        title="Perubahan belum disimpan"
        description="Perubahan pada preferensi notifikasi belum disimpan. Yakin ingin meninggalkan halaman ini?"
        confirmLabel="Tinggalkan"
        cancelLabel="Tetap di halaman"
        destructive
        onConfirm={guard.discard}
      />
    </>
  );
}
