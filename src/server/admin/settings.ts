import 'server-only';
import { updateTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETTINGS_TAG } from '@/server/catalog/menu';

/** The Taking-orders switch (E35, E36). The public site reflects it straight away. */
export async function setAcceptingOrders(on: boolean): Promise<{ ok: boolean }> {
  const { error } = await createAdminClient().from('store_settings').update({ accepting_orders: on }).eq('id', true);
  if (error) return { ok: false };
  updateTag(SETTINGS_TAG);
  return { ok: true };
}
