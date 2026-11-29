'use client'; // Error boundaries must be Client Components

import Link from 'next/link';
import { useEffect } from 'react';
import { Leaf } from '@/components/brand/leaf';

/** Branded fallback when a page fails to load (e.g. the database is briefly unreachable). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[80vh] flex-col items-center justify-center px-8 text-center">
      <Leaf variant="todo" size={110} />
      <h1 className="mt-5 mb-1.5 text-[26px]">Something went wrong</h1>
      <p className="mb-5 max-w-64 text-sm text-ink-2">We couldn&apos;t load this page. Please try again in a moment.</p>
      <div className="flex w-full max-w-xs flex-wrap gap-2">
        <button type="button" onClick={() => retry()} className="h-12 flex-[1_1_140px] rounded-xl bg-forest px-5 text-[15px] font-semibold text-white">
          Try again
        </button>
        <Link href="/" className="flex h-12 flex-[1_1_140px] items-center justify-center rounded-xl border-[1.5px] border-forest px-5 text-[15px] font-semibold whitespace-nowrap text-forest">
          Back to the menu
        </Link>
      </div>
    </main>
  );
}
