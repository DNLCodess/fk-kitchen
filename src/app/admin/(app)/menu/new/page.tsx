import Link from 'next/link';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { ItemEditor } from '../item-editor';

export const metadata = { title: 'Add item' };

export default function NewItemPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-4">
      <Link href="/admin/menu" className="inline-flex h-12 items-center text-[17px] font-semibold text-forest">‹ Menu</Link>
      <h1 className="mb-4 text-[28px]">Add item</h1>
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
    </main>
  );
}

async function Gate() {
  await requireOwner();
  return <ItemEditor />;
}
