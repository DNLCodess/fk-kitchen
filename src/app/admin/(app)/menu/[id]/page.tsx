import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { getMenuFresh } from '@/server/catalog/fresh';
import { ItemEditor } from '../item-editor';

export const metadata = { title: 'Edit item' };

export default function EditItemPage(props: PageProps<'/admin/menu/[id]'>) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-4">
      <Link href="/admin/menu" className="inline-flex h-12 items-center text-[17px] font-semibold text-forest">‹ Menu</Link>
      <Suspense fallback={<p className="text-[17px]">Loading…</p>}>
        <Inner params={props.params} />
      </Suspense>
    </main>
  );
}

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const item = (await getMenuFresh()).find((m) => m.id === id);
  if (!item) notFound();
  return (
    <>
      <h1 className="mb-4 text-[28px]">{item.name}</h1>
      <ItemEditor
        id={item.id}
        imagePath={item.imagePath}
        initial={{ name: item.name, priceKobo: item.priceKobo, description: item.description ?? '', badge: item.badge ?? '', isFeatured: item.isFeatured, sortOrder: item.sortOrder, seoTitle: item.seoTitle ?? '', seoDescription: item.seoDescription ?? '', imageAlt: item.imageAlt ?? '' }}
      />
    </>
  );
}
