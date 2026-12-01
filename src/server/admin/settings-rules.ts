import { z } from 'zod';
import { normalizeNigerianPhone } from '@/lib/phone';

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
