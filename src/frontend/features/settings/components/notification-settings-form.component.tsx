'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { notificationSettingsSchema, type NotificationSettings } from '@shared/schemas/notifications/notification-settings.schema';
import { updateNotificationSettingsAction } from '@backend/features/notifications/actions/update-notification-settings.action';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Label } from '../../../shared/components/ui/label';
import { Switch } from '../../../shared/components/ui/switch';

type ToggleItem = {
  name: keyof NotificationSettings;
  id: string;
  label: string;
  description: string;
};

const TOGGLE_ITEMS: ToggleItem[] = [
  {
    name: 'emailEnabled',
    id: 'prodi-notif-email',
    label: 'Notifikasi Email Prodi',
    description: 'Aktifkan pengiriman notifikasi workflow melalui email (SMTP atau sandbox).',
  },
  {
    name: 'pushEnabled',
    id: 'prodi-notif-push',
    label: 'Notifikasi Push Browser Prodi',
    description: 'Aktifkan pengiriman notifikasi Web Push ke browser pengguna yang berlangganan.',
  },
  {
    name: 'notifyOnSubmitted',
    id: 'prodi-notif-submitted',
    label: 'Kirim saat Entri Diajukan',
    description: 'Beritahu Kaprodi ketika ada entri LKPS yang diajukan untuk verifikasi.',
  },
  {
    name: 'notifyOnReturned',
    id: 'prodi-notif-returned',
    label: 'Kirim saat Entri Dikembalikan',
    description: 'Beritahu pemilik entri ketika Kaprodi mengembalikan entri untuk perbaikan.',
  },
];

export function NotificationSettingsForm({ initial }: { initial: NotificationSettings }) {
  const router = useRouter();
  const form = useForm<NotificationSettings>({
    resolver: zodResolver(notificationSettingsSchema),
    defaultValues: initial,
  });
  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: updateNotificationSettingsAction,
    successMessage: 'Pengaturan notifikasi prodi disimpan.',
    onSuccess: (saved) => {
      form.reset(saved);
      router.refresh();
    },
  });
  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  return (
    <>
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>
            <h2 className="text-base font-semibold leading-none">Pengaturan Notifikasi Prodi</h2>
          </CardTitle>
          <CardDescription>
            Kendalikan saluran email dan push browser di tingkat program studi. Lonceng notifikasi pada bilah atas tetap aktif sebagai sumber status utama.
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
              {TOGGLE_ITEMS.map((item) => (
                <Controller
                  key={item.name}
                  control={form.control}
                  name={item.name}
                  render={({ field }) => (
                    <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-col gap-0.5">
                        <Label htmlFor={item.id} className="cursor-pointer text-sm font-medium">
                          {item.label}
                        </Label>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                      <Switch
                        id={item.id}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={isSubmitting}
                      />
                    </div>
                  )}
                />
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                Simpan Pengaturan Notifikasi
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={guard.isPrompting}
        onOpenChange={(open) => !open && guard.keepEditing()}
        title="Perubahan belum disimpan"
        description="Perubahan pada pengaturan notifikasi belum disimpan. Yakin ingin meninggalkan halaman ini?"
        confirmLabel="Tinggalkan"
        cancelLabel="Tetap di halaman"
        destructive
        onConfirm={guard.discard}
      />
    </>
  );
}
