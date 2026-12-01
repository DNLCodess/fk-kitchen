'use client';

import Link from 'next/link';
import { Leaf } from '@/components/brand/leaf';
import { useCart } from '@/components/cart/cart-provider';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { MenuPhoto } from './menu-photo';
import { QtyStepper } from './qty-stepper';

/** The best-seller banner at the top of the menu (Egg & Fish). */
export function FeaturedCard({ item, canOrder }: { item: MenuItem; canOrder: boolean }) {
  const { cart, add, setQuantity, maxQtyPerItem } = useCart();
  const qty = cart.lines[item.id] ?? 0;
  const disabled = !item.isAvailable || !canOrder;
  return (
    <div className="mx-4 my-2 grid grid-cols-[1fr_128px] overflow-hidden rounded-[20px] bg-[var(--leaf-tint)] sm:grid-cols-[1fr_200px]">
      <div className="min-w-0 py-4 pr-2 pl-4">
        {item.badge && (
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-tint)] py-0.5 pr-2.5 pl-1.5 text-xs font-semibold text-[var(--gold-text)]">
            <Leaf variant="gold" size={15} />
            {item.badge}
          </span>
        )}
        <Link href={`/menu/${item.slug}`} className="block">
          <h3 className="text-[22px] leading-tight">{item.name}</h3>
        </Link>
        {item.description && <p className="mt-1 mb-3 text-[13px] text-[#33413A]">{item.description}</p>}
        <div className="flex items-center gap-3">
          <span className="text-xl font-semibold">{formatNaira(item.priceKobo)}</span>
          {qty > 0 && !disabled ? (
            <QtyStepper name={item.name} quantity={qty} max={maxQtyPerItem} onChange={(q) => setQuantity(item.id, q)} />
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => add(item.id)}
              aria-label={`Add ${item.name} to cart`}
              className="h-10 rounded-xl bg-forest px-4 text-sm font-semibold text-white disabled:bg-line disabled:text-ink-2"
            >
              Add
            </button>
          )}
        </div>
      </div>
      <MenuPhoto src={item.imagePath} alt={item.name} sizes="(min-width: 640px) 200px, 128px" className="h-full min-h-[150px]" />
    </div>
  );
}
