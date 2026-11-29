import 'server-only';
import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/admin';
import { menuRow, settingsRow } from './rows';
import type { MenuItem, StoreSettings } from './types';

const MENU_COLUMNS = 'id, slug, name, description, price_kobo, image_path, is_available, is_featured, badge, sort_order';

export const getMenu = cache(async (): Promise<MenuItem[]> => {
  const { data, error } = await createAdminClient().from('menu_items').select(MENU_COLUMNS).order('sort_order');
  if (error) throw new Error(`Could not load the menu: ${error.message}`);
  return (data ?? []).map((r) => menuRow.parse(r));
});

export const getMenuItem = cache(async (slug: string): Promise<MenuItem | null> => {
  return (await getMenu()).find((m) => m.slug === slug) ?? null;
});

export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  const { data, error } = await createAdminClient().from('store_settings').select('*').single();
  if (error) throw new Error(`Could not load store settings: ${error.message}`);
  return settingsRow.parse(data);
});
