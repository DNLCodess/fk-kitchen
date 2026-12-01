import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { menuRow, settingsRow } from './rows';
import type { MenuItem, StoreSettings } from './types';

const MENU_COLUMNS = 'id, slug, name, description, price_kobo, image_path, is_available, is_featured, badge, sort_order, seo_title, seo_description, image_alt';

/** Cache tags. Owner edits call revalidateTag(...) so changes show immediately. */
export const MENU_TAG = 'menu';
export const SETTINGS_TAG = 'store-settings';

export async function getMenu(): Promise<MenuItem[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(MENU_TAG);
  const { data, error } = await createAdminClient().from('menu_items').select(MENU_COLUMNS).order('sort_order');
  if (error) throw new Error(`Could not load the menu: ${error.message}`);
  return (data ?? []).map((r) => menuRow.parse(r));
}

export async function getMenuItem(slug: string): Promise<MenuItem | null> {
  return (await getMenu()).find((m) => m.slug === slug) ?? null;
}

export async function getStoreSettings(): Promise<StoreSettings> {
  'use cache';
  cacheLife('minutes');
  cacheTag(SETTINGS_TAG);
  const { data, error } = await createAdminClient().from('store_settings').select('*').single();
  if (error) throw new Error(`Could not load store settings: ${error.message}`);
  return settingsRow.parse(data);
}
