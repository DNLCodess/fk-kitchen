'use client';

import { useState } from 'react';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import type { MenuItem } from '@/server/catalog/types';
import { CartBar } from './cart-bar';
import { CartPanel } from './cart-panel';

/** Sticky cart bar plus the cart bottom sheet it opens. */
export function CartDock({ menu, isOpen, closedMessage }: { menu: MenuItem[]; isOpen: boolean; closedMessage: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <CartBar menu={menu} isOpen={isOpen} closedMessage={closedMessage} onOpen={() => setOpen(true)} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-xl">
          <DrawerTitle className="sr-only">Your cart</DrawerTitle>
          <div className="overflow-y-auto pt-2">
            <CartPanel menu={menu} onBrowse={() => setOpen(false)} />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
