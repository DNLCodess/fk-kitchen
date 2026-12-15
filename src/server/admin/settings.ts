import 'server-only';
import { updateTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETTINGS_TAG } from '@/server/catalog/menu';
import { serverEnv } from '@/lib/env';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import { parseDeliveryPatch, parseSettingsPatch, type DeliveryInput, type SettingsInput } from './settings-rules';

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

type DeliveryForm = Omit<DeliveryInput, 'deliveryEnabled'>;

/** The one-tap Delivery switch (FR-21). Refused until delivery can actually quote. */
export async function setDeliveryEnabled(on: boolean): Promise<{ ok: true } | { ok: false; fields: string[] }> {
  const s = await getStoreSettingsFresh();
  const r = parseDeliveryPatch(
    { deliveryEnabled: on, deliveryMode: s.deliveryMode, kitchenLat: s.kitchenLat, kitchenLng: s.kitchenLng, manualDeliveryBands: s.manualDeliveryBands },
    { radiusKm: s.deliveryRadiusKm, companyConnected: serverEnv().deliveryProvider !== null },
  );
  if (!r.ok) return r;
  const { error } = await createAdminClient().from('store_settings').update({ delivery_enabled: on }).eq('id', true);
  if (error) return { ok: false, fields: [] };
  updateTag(SETTINGS_TAG);
  return { ok: true };
}

/** Delivery mode, kitchen pin and own-rider prices (FR-30). The switch keeps its current position. */
export async function updateDeliverySettings(raw: DeliveryForm): Promise<{ ok: true } | { ok: false; fields: string[] }> {
  const s = await getStoreSettingsFresh();
  const r = parseDeliveryPatch({ ...raw, deliveryEnabled: s.deliveryEnabled }, { radiusKm: s.deliveryRadiusKm, companyConnected: serverEnv().deliveryProvider !== null });
  if (!r.ok) return r;
  const { error } = await createAdminClient().from('store_settings').update(r.patch).eq('id', true);
  if (error) return { ok: false, fields: [] };
  updateTag(SETTINGS_TAG);
  return { ok: true };
}
