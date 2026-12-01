import { Suspense } from 'react';
import { Logo } from '@/components/brand/logo';
import { LoginForm } from '@/components/admin/login-form';
import { safeNext } from '@/server/auth/proxy-rules';
import { signInAction } from './actions';
import { ForgotPassword } from './forgot';

export default function LoginPage(props: PageProps<'/admin/login'>) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-14 pb-16">
      <Logo size={72} title="FK Kitchen" />
      <h1 className="mt-6 text-[30px]">Kitchen sign in</h1>
      <p className="mt-1 mb-7 text-[16px] text-[var(--owner-ink-2)]">For the FK Kitchen owner.</p>
      <Suspense fallback={null}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<'/admin/login'>['searchParams'] }) {
  const next = (await searchParams).next;
  return <LoginForm action={signInAction} next={safeNext(typeof next === 'string' ? next : null)} onForgot={<ForgotPassword />} />;
}
