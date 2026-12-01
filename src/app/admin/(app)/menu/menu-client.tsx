'use client';

import { MenuList } from '@/components/admin/menu-list';
import type { MenuItem } from '@/server/catalog/types';
import { setSoldOutAction } from './actions';

export function MenuClient({ items }: { items: MenuItem[] }) {
  return <MenuList items={items} setSoldOut={async (id, soldOut) => ({ ok: (await setSoldOutAction(id, soldOut)).ok })} />;
}
