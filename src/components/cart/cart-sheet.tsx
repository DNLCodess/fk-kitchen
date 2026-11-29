'use client';

import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import type { MenuItem } from '@/server/catalog/types';
import { CartPanel } from './cart-panel';

/** The cart as a bottom sheet. */
export function CartSheet({ menu, open, onOpenChange }: { menu: MenuItem[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-xl">
        <DrawerTitle className="sr-only">Your cart</DrawerTitle>
        <DrawerDescription className="sr-only">Change quantities, choose delivery or pickup, then go to checkout.</DrawerDescription>
        <div className="overflow-y-auto pt-2 pb-[env(safe-area-inset-bottom)]">
          <CartPanel menu={menu} onBrowse={() => onOpenChange(false)} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
