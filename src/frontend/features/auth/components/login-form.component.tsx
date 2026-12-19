'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { signInSchema } from '@shared/schemas/auth/sign-in.schema';
import { signInAction } from '@backend/features/auth/actions/sign-in.action';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

type SignInValues = { email: string; password: string };

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });
  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: signInAction,
    successMessage: 'Berhasil masuk.',
    onSuccess: (data) => {
      router.push(data.redirectTo);
      router.refresh();
    },
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input type="email" autoComplete="email" placeholder="Masukkan email" className="h-10" {...form.register('email')} />
      </FormField>
      <FormField
        id="password"
        label="Kata Sandi"
        error={form.formState.errors.password?.message}
        endAdornment={
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            {showPassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          </button>
        }
      >
        <Input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan kata sandi" {...form.register('password')} className="h-10 pr-10" />
      </FormField>
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        Masuk
      </Button>
      <p className="text-center text-sm text-muted-foreground">Lupa kata sandi? Hubungi Admin Sistem.</p>
    </form>
  );
}
