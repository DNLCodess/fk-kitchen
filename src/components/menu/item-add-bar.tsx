'use client';

import { useState } from 'react';
import { CartSheet } from '@/components/cart/cart-sheet';
import { useCart } from '@/components/cart/cart-provider';
import { cartCount, cartSubtotal } from '@/lib/cart';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { QtyStepper } from './qty-stepper';

type Status = { kind: 'added' } | { kind: 'at-max' } | null;

/** Bottom bar on the item page: choose quantity, add, then view the cart (all within thumb reach). */
export function ItemAddBar({
  item,
  menu,
  canOrder,
  closedMessage,
}: {
  item: MenuItem;
  menu: MenuItem[];
  canOrder: boolean;
  closedMessage: string;
}) {
  const { cart, setQuantity, maxQtyPerItem } = useCart();
  const [qty, setQty] = useState(1);
  const [status, setStatus] = useState<Status>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const disabled = !canOrder || !item.isAvailable;
  const inCart = cart.lines[item.id] ?? 0;
  const count = cartCount(cart, menu);
  const label = !item.isAvailable ? 'Sold out today' : !canOrder ? closedMessage : `Add to cart ${formatNaira(item.priceKobo * qty)}`;

  const add = () => {
    if (inCart >= maxQtyPerItem) {
      setStatus({ kind: 'at-max' });
      return;
    }
    setQuantity(item.id, Math.min(inCart + qty, maxQtyPerItem));
    setStatus({ kind: 'added' });
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {status && (
        <div role="status" className="mx-auto mb-2.5 flex max-w-xl items-center justify-between gap-3 text-[13.5px] text-ink">
          <span className="min-w-0">
            {status.kind === 'added' ? 'Added to your cart.' : `You already have the most you can order of this item (${maxQtyPerItem}).`}
          </span>
          {count > 0 && (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="h-10 shrink-0 rounded-xl bg-forest-ink px-3.5 text-[13.5px] font-semibold whitespace-nowrap text-white"
            >
              View cart · {formatNaira(cartSubtotal(cart, menu))}
            </button>
          )}
        </div>
      )}
      <div className="mx-auto flex max-w-xl items-center gap-2.5">
        {!disabled && (
          <QtyStepper name={item.name} quantity={qty} min={1} max={maxQtyPerItem} onChange={(q) => setQty(Math.max(1, q))} size="lg" />
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={add}
          className="h-12 min-w-0 flex-1 rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white disabled:border disabled:border-line disabled:bg-soft disabled:text-ink"
        >
          {label}
        </button>
      </div>
      <CartSheet menu={menu} open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}
