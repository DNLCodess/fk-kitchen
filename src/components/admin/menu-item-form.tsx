'use client';

import { useState } from 'react';
import { seoDescription, seoTitle } from '@/server/catalog/seo';

export type MenuItemValues = {
  name: string;
  priceKobo: number;
  description: string;
  badge: string;
  isFeatured: boolean;
  sortOrder: number;
  seoTitle: string;
  seoDescription: string;
  imageAlt: string;
};

const field = 'h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]';
const label = 'mb-2 block text-[16px] font-semibold';

/** Add/edit a menu item, including how it appears on Google (FR-29, FR-43; mockup screens-5). */
export function MenuItemForm({
  initial,
  onSubmit,
  busy = false,
  error,
}: {
  initial?: Partial<MenuItemValues>;
  onSubmit: (v: MenuItemValues) => void;
  busy?: boolean;
  error?: string | null;
}) {
  const [v, setV] = useState({
    name: initial?.name ?? '',
    price: initial?.priceKobo ? String(initial.priceKobo / 100) : '',
    description: initial?.description ?? '',
    badge: initial?.badge ?? '',
    isFeatured: initial?.isFeatured ?? false,
    sortOrder: initial?.sortOrder ?? 0,
    seoTitle: initial?.seoTitle ?? '',
    seoDescription: initial?.seoDescription ?? '',
    imageAlt: initial?.imageAlt ?? '',
  });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV({ ...v, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });
  const priceKobo = Math.round(Number(v.price) * 100);
  const preview = { name: v.name || 'Item name', description: v.description, priceKobo: priceKobo > 0 ? priceKobo : 0, seoTitle: v.seoTitle, seoDescription: v.seoDescription };

  return (
    <form
      className="space-y-5 pb-28"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.name.trim().length < 2) return setProblem('Give the item a name.');
        if (!Number.isFinite(priceKobo) || priceKobo <= 0) return setProblem('Enter a price above ₦0.');
        setProblem(null);
        onSubmit({ name: v.name.trim(), priceKobo, description: v.description, badge: v.badge, isFeatured: v.isFeatured, sortOrder: Number(v.sortOrder) || 0, seoTitle: v.seoTitle, seoDescription: v.seoDescription, imageAlt: v.imageAlt });
      }}
    >
      <div>
        <label htmlFor="name" className={label}>Name</label>
        <input id="name" value={v.name} onChange={set('name')} className={field} />
      </div>
      <div>
        <label htmlFor="price" className={label}>Price (₦)</label>
        <input id="price" inputMode="decimal" value={v.price} onChange={set('price')} className={`${field} tabular-nums`} />
      </div>
      <div>
        <label htmlFor="description" className={label}>Description</label>
        <textarea id="description" value={v.description} onChange={set('description')} rows={2} className="w-full rounded-xl border-[1.5px] border-line px-4 py-3 text-[18px]" />
      </div>
      <label className="flex min-h-14 items-center gap-3 rounded-xl border-[1.5px] border-line px-4 text-[17px]">
        <input type="checkbox" checked={v.isFeatured} onChange={set('isFeatured')} className="h-6 w-6" />
        Best seller (shown first on the menu)
      </label>

      <section aria-label="How it appears on Google" className="space-y-3 rounded-2xl bg-soft p-4">
        <h2 className="text-[19px]">How it appears on Google</h2>
        <div className="rounded-xl bg-white p-3">
          <p className="text-[18px] text-[#1a0dab]">{seoTitle(preview)}</p>
          <p className="text-[15px] text-[var(--owner-ink-2)]">{seoDescription(preview)}</p>
        </div>
        <div>
          <label htmlFor="seoTitle" className={label}>Google title (optional)</label>
          <input id="seoTitle" value={v.seoTitle} onChange={set('seoTitle')} maxLength={70} className={field} />
        </div>
        <div>
          <label htmlFor="seoDescription" className={label}>Google description (optional)</label>
          <textarea id="seoDescription" value={v.seoDescription} onChange={set('seoDescription')} maxLength={160} rows={2} className="w-full rounded-xl border-[1.5px] border-line px-4 py-3 text-[18px]" />
        </div>
        <div>
          <label htmlFor="imageAlt" className={label}>Photo description (for blind visitors and Google)</label>
          <input id="imageAlt" value={v.imageAlt} onChange={set('imageAlt')} maxLength={150} className={field} />
        </div>
      </section>

      {(problem || error) && (
        <p role="alert" className="rounded-xl bg-[var(--danger-tint)] px-4 py-3 text-[16px] text-[var(--danger)]">
          {problem ?? error}
        </p>
      )}
      <div className="fixed inset-x-0 bottom-[76px] z-30 border-t border-line bg-white px-4 py-3">
        <button type="submit" disabled={busy} className="mx-auto block h-14 w-full max-w-xl rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Save item'}
        </button>
      </div>
    </form>
  );
}
