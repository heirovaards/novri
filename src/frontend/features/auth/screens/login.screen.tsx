import { redirect } from 'next/navigation';
import { getSessionUser } from '@backend/auth/get-session-user';
import { getLandingPath } from '@backend/auth/get-landing-path';
import { appRoutes } from '@shared/constants/app-routes';
import { AppLogo } from '../../../shared/components/layout/app-logo.component';
import { LoginForm } from '../components/login-form.component';

export async function LoginScreen() {
  const user = await getSessionUser();
  if (user) redirect(user.mustChangePassword ? appRoutes.changePassword : getLandingPath(user));

  return (
    <div className="flex min-h-screen flex-wrap bg-card">
      <section className="bg-primary flex min-w-0 flex-[1_1_520px] flex-col justify-between gap-12 px-8 py-12 text-white lg:px-[72px] lg:py-16">
        <AppLogo tone="dark" className="h-[52px] lg:h-[72px]" priority />

        <div className="flex max-w-[520px] flex-col gap-5">
          <span aria-hidden className="bg-warning h-[3px] w-12 rounded-sm" />
          <h1 className="text-3xl leading-[1.15] font-bold lg:text-[40px]">Sistem Informasi LKPS</h1>
          <p className="text-[15px] leading-relaxed text-white/80">
            Laporan Kinerja Program Studi — Program Studi Sistem Informasi · Fakultas Biosains, Teknologi, dan Inovasi · Universitas Katolik Indonesia Atma Jaya.
          </p>
          <p className="text-warning mt-2 text-sm font-semibold tracking-[0.06em]">Amanat · Unggul · Profesional · Peduli</p>
        </div>

        <p className="text-xs text-white/70">Mengacu pada Instrumen APS S1-LKPS · LAM INFOKOM 2.1 (2025)</p>
      </section>

      <section className="flex min-w-0 flex-[1_1_480px] items-center justify-center px-8 py-16">
        <div className="flex w-full max-w-[380px] flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[28px] font-bold">Selamat Datang!</h2>
            <p className="text-muted-foreground text-[13.5px]">Masuk menggunakan akun yang terdaftar di sistem.</p>
          </div>

          <LoginForm />

          <p className="text-muted-foreground mt-6 text-center text-xs">© 2026 Program Studi Sistem Informasi · Universitas Katolik Indonesia Atma Jaya</p>
        </div>
      </section>
    </div>
  );
}
