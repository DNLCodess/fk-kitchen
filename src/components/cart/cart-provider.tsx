'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EMPTY_CART, addItem, parseCart, setFulfillment, setQty, type Cart, type Fulfillment } from '@/lib/cart';

const STORAGE_KEY = 'fk-cart';

type CartApi = {
  cart: Cart;
  ready: boolean;
  add: (id: string) => void;
  setQuantity: (id: string, qty: number) => void;
  setMode: (f: Fulfillment) => void;
  clear: () => void;
  maxQtyPerItem: number;
};

const CartContext = createContext<CartApi | null>(null);

export function CartProvider({ children, maxQtyPerItem }: { children: ReactNode; maxQtyPerItem: number }) {
  const [cart, setCart] = useState<Cart>(EMPTY_CART);
  const [ready, setReady] = useState(false);

  // Load after mount so server and client render the same first frame.
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from storage
    setCart(parseCart(stored));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart, ready]);

  const add = useCallback((id: string) => setCart((c) => addItem(c, id, maxQtyPerItem)), [maxQtyPerItem]);
  const setQuantity = useCallback(
    (id: string, qty: number) => setCart((c) => setQty(c, id, Math.min(qty, maxQtyPerItem))),
    [maxQtyPerItem],
  );
  const setMode = useCallback((f: Fulfillment) => setCart((c) => setFulfillment(c, f)), []);
  const clear = useCallback(() => setCart((c) => ({ ...EMPTY_CART, fulfillment: c.fulfillment })), []);

  const value = useMemo(
    () => ({ cart, ready, add, setQuantity, setMode, clear, maxQtyPerItem }),
    [cart, ready, add, setQuantity, setMode, clear, maxQtyPerItem],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
