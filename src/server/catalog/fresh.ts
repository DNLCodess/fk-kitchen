import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { menuRow, settingsRow } from './rows';
import type { MenuItem, StoreSettings } from './types';

/** Uncached reads for Pay-time validation, so a sold-out or price change is never missed (E1, E2). */
export async function getMenuFresh(): Promise<MenuItem[]> {
  const { data, error } = await createAdminClient()
    .from('menu_items')
    .select('id, slug, name, description, price_kobo, image_path, is_available, is_featured, badge, sort_order, seo_title, seo_description, image_alt')
    .order('sort_order');
  if (error) throw new Error(`Could not load the menu: ${error.message}`);
  return (data ?? []).map((r) => menuRow.parse(r));
}

export async function getStoreSettingsFresh(): Promise<StoreSettings> {
  const { data, error } = await createAdminClient().from('store_settings').select('*').single();
  if (error) throw new Error(`Could not load store settings: ${error.message}`);
  return settingsRow.parse(data);
}
