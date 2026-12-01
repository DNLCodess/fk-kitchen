'use client';

import { cartCount, cartSubtotal } from '@/lib/cart';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { useCart } from './cart-provider';

/** Sticky bottom bar: shows the cart once something is in it, or when ordering opens if closed. */
export function CartBar({
  menu,
  isOpen,
  closedMessage,
  onOpen,
}: {
  menu: MenuItem[];
  isOpen: boolean;
  closedMessage: string;
  onOpen?: () => void;
}) {
  const { cart } = useCart();
  const count = cartCount(cart, menu);

  if (!isOpen) {
    return (
      <div className="fixed inset-x-3.5 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-2xl border border-line bg-soft px-[18px] py-3.5 text-[15px] font-semibold text-ink shadow-sm">
        {closedMessage}
      </div>
    );
  }
  if (count === 0) return null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed inset-x-3.5 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-center justify-between rounded-2xl bg-forest-ink px-[18px] py-3.5 text-left text-white shadow-lg"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">View cart</span>
        <span className="block text-xs text-[var(--on-forest)]">
          {count} {count === 1 ? 'item' : 'items'}
          {cart.fulfillment === 'pickup' ? ', pickup' : ''}
        </span>
      </span>
      <span className="text-[15px] font-semibold text-gold">{formatNaira(cartSubtotal(cart, menu))}</span>
    </button>
  );
}
