import 'server-only';
import { updateTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETTINGS_TAG } from '@/server/catalog/menu';
import { parseSettingsPatch, type SettingsInput } from './settings-rules';

/** The Taking-orders switch (E35, E36). The public site reflects it straight away. */
export async function setAcceptingOrders(on: boolean): Promise<{ ok: boolean }> {
  const { error } = await createAdminClient().from('store_settings').update({ accepting_orders: on }).eq('id', true);
  if (error) return { ok: false };
  updateTag(SETTINGS_TAG);
  return { ok: true };
}

/** Save the owner's settings (FR-30); the public site updates straight away. */
export async function updateSettings(raw: SettingsInput): Promise<{ ok: true } | { ok: false; fields: string[] }> {
  const r = parseSettingsPatch(raw);
  if (!r.ok) return { ok: false, fields: r.fields };
  const { error } = await createAdminClient().from('store_settings').update(r.patch).eq('id', true);
  if (error) return { ok: false, fields: [] };
  updateTag(SETTINGS_TAG);
  return { ok: true };
}
