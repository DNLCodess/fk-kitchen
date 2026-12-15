'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_MAX_ITEMS,
  EMPTY_CART,
  addItem,
  parseCart,
  setFulfillment,
  setQty,
  wouldExceedOrderCap,
  type Cart,
  type Fulfillment,
} from '@/lib/cart';
import { whatsappLink } from '@/lib/phone';
import { trackEvent } from '@/lib/analytics';

const STORAGE_KEY = 'fk-cart';
const ALL_OPTIONS: Fulfillment[] = ['delivery', 'pickup'];

type CartApi = {
  cart: Cart;
  ready: boolean;
  add: (id: string) => void;
  setQuantity: (id: string, qty: number) => void;
  setMode: (f: Fulfillment) => void;
  clear: () => void;
  maxQtyPerItem: number;
  maxItemsPerOrder: number;
  /** Fulfilment options the kitchen currently offers (store settings). */
  fulfillmentOptions: Fulfillment[];
};

const CartContext = createContext<CartApi | null>(null);

export function CartProvider({
  children,
  maxQtyPerItem,
  maxItemsPerOrder = DEFAULT_MAX_ITEMS,
  fulfillmentOptions = ALL_OPTIONS,
  kitchenPhone,
}: {
  children: ReactNode;
  maxQtyPerItem: number;
  maxItemsPerOrder?: number;
  fulfillmentOptions?: Fulfillment[];
  kitchenPhone?: string;
}) {
  const [stored, setCart] = useState<Cart>(EMPTY_CART);
  const [ready, setReady] = useState(false);
  const [capHit, setCapHit] = useState(false);

  // Load after mount so server and client render the same first frame.
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from storage
    setCart(parseCart(raw));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {}
  }, [stored, ready]);

  // A mode the kitchen switched off falls back to one it offers (e.g. delivery off → pickup).
  const cart = useMemo<Cart>(
    () => (fulfillmentOptions.includes(stored.fulfillment) ? stored : { ...stored, fulfillment: fulfillmentOptions[0] ?? stored.fulfillment }),
    [stored, fulfillmentOptions],
  );

  const add = useCallback(
    (id: string) => {
      trackEvent('add_to_cart');
      setCart((c) => {
        if (wouldExceedOrderCap(c, maxItemsPerOrder)) setCapHit(true);
        return addItem(c, id, maxQtyPerItem, maxItemsPerOrder);
      });
    },
    [maxQtyPerItem, maxItemsPerOrder],
  );
  const setQuantity = useCallback(
    (id: string, qty: number) =>
      setCart((c) => {
        const next = setQty(c, id, Math.min(qty, maxQtyPerItem), maxItemsPerOrder);
        if ((next.lines[id] ?? 0) < Math.min(qty, maxQtyPerItem)) setCapHit(true);
        return next;
      }),
    [maxQtyPerItem, maxItemsPerOrder],
  );
  const setMode = useCallback((f: Fulfillment) => setCart((c) => setFulfillment(c, f)), []);
  const clear = useCallback(() => setCart((c) => ({ ...EMPTY_CART, fulfillment: c.fulfillment })), []);

  const value = useMemo(
    () => ({ cart, ready, add, setQuantity, setMode, clear, maxQtyPerItem, maxItemsPerOrder, fulfillmentOptions }),
    [cart, ready, add, setQuantity, setMode, clear, maxQtyPerItem, maxItemsPerOrder, fulfillmentOptions],
  );
  return (
    <CartContext.Provider value={value}>
      {children}
      {capHit && (
        <div role="status" className="fixed inset-x-3.5 bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] z-50 mx-auto max-w-xl rounded-2xl border border-line bg-white p-4 text-[14.5px] shadow-lg">
          <p>
            That&apos;s the most we can take online ({maxItemsPerOrder} wraps). For bigger orders, message us and we&apos;ll
            sort it out.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {kitchenPhone && (
              <a
                href={whatsappLink(kitchenPhone, 'Hello FK Kitchen, I would like to place a large order.')}
                className="flex h-11 flex-[1_1_140px] items-center justify-center rounded-xl bg-forest px-4 font-semibold whitespace-nowrap text-white"
              >
                Message us on WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => setCapHit(false)}
              className="h-11 flex-[1_1_100px] rounded-xl border-[1.5px] border-line px-4 font-semibold whitespace-nowrap"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
}

/** The cart API, or null outside a CartProvider (for components that work either way). */
export function useCartMaybe(): CartApi | null {
  return useContext(CartContext);
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
