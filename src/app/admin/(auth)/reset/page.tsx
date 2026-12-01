import { Suspense } from 'react';
import { NewPasswordForm } from './new-password-form';

export default function ResetPage(props: PageProps<'/admin/reset'>) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-14 pb-16">
      <h1 className="text-[30px]">Choose a new password</h1>
      <Suspense fallback={null}>
        <Inner searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Inner({ searchParams }: { searchParams: PageProps<'/admin/reset'>['searchParams'] }) {
  const t = (await searchParams).token_hash;
  return <NewPasswordForm tokenHash={typeof t === 'string' ? t : ''} />;
}
