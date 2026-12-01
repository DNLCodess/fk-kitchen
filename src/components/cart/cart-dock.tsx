'use client';

import { useState } from 'react';
import type { MenuItem } from '@/server/catalog/types';
import { CartBar } from './cart-bar';
import { CartSheet } from './cart-sheet';

/** Sticky cart bar plus the cart bottom sheet it opens. */
export function CartDock({ menu, isOpen, closedMessage }: { menu: MenuItem[]; isOpen: boolean; closedMessage: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <CartBar menu={menu} isOpen={isOpen} closedMessage={closedMessage} onOpen={() => setOpen(true)} />
      <CartSheet menu={menu} open={open} onOpenChange={setOpen} />
    </>
  );
}
