import Link from 'next/link';
import { Leaf } from '@/components/brand/leaf';

export default function NotFound() {
  return (
    <main className="flex min-h-[80vh] flex-col items-center justify-center px-8 text-center">
      <Leaf variant="todo" size={110} />
      <h1 className="mt-5 mb-1.5 text-[26px]">We can&apos;t find that page</h1>
      <p className="mb-5 max-w-64 text-sm text-ink-2">The link may be old or mistyped. The menu is one tap away.</p>
      <Link href="/menu" className="flex h-12 items-center rounded-xl bg-forest px-5 text-[15px] font-semibold whitespace-nowrap text-white">
        Back to the menu
      </Link>
    </main>
  );
}
