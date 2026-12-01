import Link from 'next/link';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { getMenuFresh } from '@/server/catalog/fresh';
import { MenuClient } from './menu-client';

export const metadata = { title: 'Menu' };

export default function MenuAdminPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h1 className="text-[28px]">Menu</h1>
        <Link href="/admin/menu/new" className="flex h-12 items-center rounded-2xl bg-forest px-4 text-[16px] font-semibold whitespace-nowrap text-white">
          Add item
        </Link>
      </div>
      <p className="mb-2 text-[16px] text-[var(--owner-ink-2)]">Switch an item off when it sells out. Customers still see it, marked Sold out.</p>
      <Suspense fallback={<p className="text-[17px]">Loading menu…</p>}>
        <Items />
      </Suspense>
    </main>
  );
}

async function Items() {
  await requireOwner();
  return <MenuClient items={await getMenuFresh()} />;
}
