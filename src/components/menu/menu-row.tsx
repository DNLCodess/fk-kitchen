'use client';

import Link from 'next/link';
import { Leaf } from '@/components/brand/leaf';
import { useCart } from '@/components/cart/cart-provider';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { MenuPhoto } from './menu-photo';
import { QtyStepper } from './qty-stepper';

export function MenuRow({ item, canOrder }: { item: MenuItem; canOrder: boolean }) {
  const { cart, add, setQuantity, maxQtyPerItem } = useCart();
  const qty = cart.lines[item.id] ?? 0;
  const soldOut = !item.isAvailable;
  const disabled = soldOut || !canOrder;

  return (
    <li className={`grid grid-cols-[76px_1fr_auto] items-center gap-4 border-b border-line px-4 py-3.5`}>
      <Link href={`/menu/${item.slug}`} className="rounded-[14px] focus-visible:outline-2 focus-visible:outline-forest" tabIndex={-1} aria-hidden="true">
        <MenuPhoto src={item.imagePath} alt={item.name} sizes="76px" className={`h-[76px] w-[76px] rounded-[14px] ${soldOut ? 'opacity-50' : ''}`} />
      </Link>
      <div className="min-w-0">
        {item.badge && (
          <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-tint)] py-0.5 pr-2.5 pl-1.5 text-xs font-semibold text-[var(--gold-text)]">
            <Leaf variant="gold" size={15} />
            {item.badge}
          </span>
        )}
        <Link href={`/menu/${item.slug}`} className="block truncate text-base leading-tight font-semibold">
          {item.name}
        </Link>
        {item.description && <p className="mt-1 mb-2 line-clamp-2 text-[13px] leading-snug text-ink-2">{item.description}</p>}
        {soldOut ? (
          <span className="inline-flex rounded-full bg-soft px-2.5 py-1 text-xs font-semibold text-ink-2">Sold out today</span>
        ) : (
          <span className="text-[15px] font-semibold">{formatNaira(item.priceKobo)}</span>
        )}
      </div>
      {qty > 0 && !disabled ? (
        <QtyStepper name={item.name} quantity={qty} max={maxQtyPerItem} onChange={(q) => setQuantity(item.id, q)} />
      ) : (
        <button
          type="button"
          onClick={() => add(item.id)}
          disabled={disabled}
          aria-label={`Add ${item.name} to cart`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-forest text-xl text-forest transition-colors hover:bg-forest hover:text-white disabled:border-[#C5CCC8] disabled:text-[#C5CCC8] disabled:hover:bg-transparent"
        >
          +
        </button>
      )}
    </li>
  );
}
