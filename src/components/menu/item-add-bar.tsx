'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useCart } from '@/components/cart/cart-provider';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { QtyStepper } from './qty-stepper';

/** Bottom bar on the item page: choose quantity, then add (within thumb reach). */
export function ItemAddBar({ item, canOrder, closedMessage }: { item: MenuItem; canOrder: boolean; closedMessage: string }) {
  const { cart, setQuantity, maxQtyPerItem } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const disabled = !canOrder || !item.isAvailable;
  const label = !item.isAvailable ? 'Sold out today' : !canOrder ? closedMessage : `Add to cart  ${formatNaira(item.priceKobo * qty)}`;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 pt-3 pb-5">
      <div className="mx-auto flex max-w-xl items-center gap-2.5">
        {!disabled && <QtyStepper name={item.name} quantity={qty} max={maxQtyPerItem} onChange={(q) => setQty(Math.max(1, q))} size="lg" />}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setQuantity(item.id, Math.min((cart.lines[item.id] ?? 0) + qty, maxQtyPerItem));
            setAdded(true);
          }}
          className="h-12 min-w-0 flex-1 truncate rounded-xl bg-forest px-4 text-[15px] font-semibold text-white disabled:bg-soft disabled:text-ink disabled:border disabled:border-line"
        >
          {label}
        </button>
      </div>
      {added && (
        <p role="status" className="mx-auto mt-2 max-w-xl text-center text-[13px] text-ink-2">
          Added to your cart. <Link href="/" className="font-semibold text-forest underline">Back to the menu</Link>
        </p>
      )}
    </div>
  );
}
