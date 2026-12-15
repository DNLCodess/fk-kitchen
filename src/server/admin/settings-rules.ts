import { z } from 'zod';
import { normalizeNigerianPhone } from '@/lib/phone';
import { inIbadan } from '@/server/delivery/distance';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const SettingsInput = z.object({
  openTime: hhmm,
  closeTime: hhmm,
  prepBufferMin: z.number().int().min(0).max(240),
  maxQtyPerItem: z.number().int().min(1).max(200),
  maxItemsPerOrder: z.number().int().min(1).max(500),
  kitchenPhone: z.string(),
  pickupEnabled: z.boolean(),
  deliveryRadiusKm: z.number().min(1).max(30),
  closedMessage: z.string().trim().max(160).optional(),
});
export type SettingsInput = z.input<typeof SettingsInput>;

/** Validate the owner's settings into a DB patch (FR-30). */
export function parseSettingsPatch(raw: unknown) {
  const r = SettingsInput.safeParse(raw);
  if (!r.success) return { ok: false as const, fields: [...new Set(r.error.issues.map((i) => i.path.join('.')))] };
  const v = r.data;
  if (v.openTime >= v.closeTime) return { ok: false as const, fields: ['closeTime'] };
  const phone = normalizeNigerianPhone(v.kitchenPhone);
  if (!phone) return { ok: false as const, fields: ['kitchenPhone'] };
  return {
    ok: true as const,
    patch: {
      open_time: v.openTime,
      close_time: v.closeTime,
      prep_buffer_min: v.prepBufferMin,
      max_qty_per_item: v.maxQtyPerItem,
      max_items_per_order: v.maxItemsPerOrder,
      kitchen_phone: phone,
      pickup_enabled: v.pickupEnabled,
      delivery_radius_km: v.deliveryRadiusKm,
      closed_message: v.closedMessage?.trim() || null,
    },
  };
}

const Band = z.object({ upToKm: z.number().positive().max(30), feeKobo: z.number().int().min(1).max(2_000_000) });
export const DeliveryInput = z.object({
  deliveryEnabled: z.boolean(),
  deliveryMode: z.enum(['provider', 'manual']),
  kitchenLat: z.number().nullable(),
  kitchenLng: z.number().nullable(),
  manualDeliveryBands: z.array(Band).max(6),
});
export type DeliveryInput = z.input<typeof DeliveryInput>;

/**
 * Validate the delivery settings into a DB patch (FR-21, FR-30): the kitchen pin in Ibadan,
 * own-rider prices that ascend within the radius, and delivery only on once it can quote.
 */
export function parseDeliveryPatch(raw: unknown, ctx: { radiusKm: number; companyConnected: boolean }) {
  const r = DeliveryInput.safeParse(raw);
  if (!r.success) {
    const fields = [...new Set(r.error.issues.map((i) => String(i.path[0])))].map((f) => (f.startsWith('kitchen') ? 'kitchenPin' : f));
    return { ok: false as const, fields: [...new Set(fields)] };
  }
  const v = r.data;
  const hasPin = v.kitchenLat !== null && v.kitchenLng !== null;
  if (hasPin && !inIbadan({ lat: v.kitchenLat!, lng: v.kitchenLng! })) return { ok: false as const, fields: ['kitchenPin'] };
  const b = v.manualDeliveryBands;
  if (b.some((x, i) => x.upToKm > ctx.radiusKm || (i > 0 && x.upToKm <= b[i - 1].upToKm))) return { ok: false as const, fields: ['manualDeliveryBands'] };
  if (v.deliveryEnabled && !hasPin) return { ok: false as const, fields: ['deliveryEnabled'] };
  if (v.deliveryEnabled && v.deliveryMode === 'provider' && !ctx.companyConnected) return { ok: false as const, fields: ['deliveryMode'] };
  if (v.deliveryEnabled && v.deliveryMode === 'manual' && b.length === 0) return { ok: false as const, fields: ['manualDeliveryBands'] };
  return {
    ok: true as const,
    patch: {
      delivery_enabled: v.deliveryEnabled,
      delivery_mode: v.deliveryMode,
      kitchen_lat: v.kitchenLat,
      kitchen_lng: v.kitchenLng,
      manual_delivery_bands: b,
    },
  };
}
