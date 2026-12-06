import { z } from 'zod';
import type { MenuItem, StoreSettings } from './types';

const kobo = z.union([z.number(), z.string()]).transform(Number).pipe(z.number().int().positive());
const hhmm = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).transform((t) => t.slice(0, 5));

export const menuRow = z
  .object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    price_kobo: kobo,
    image_path: z.string().nullable(),
    is_available: z.boolean(),
    is_featured: z.boolean(),
    badge: z.string().nullable(),
    sort_order: z.number().int(),
    seo_title: z.string().nullable().optional(),
    seo_description: z.string().nullable().optional(),
    image_alt: z.string().nullable().optional(),
  })
  .transform(
    (r): MenuItem => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      priceKobo: r.price_kobo,
      imagePath: r.image_path,
      isAvailable: r.is_available,
      isFeatured: r.is_featured,
      badge: r.badge,
      sortOrder: r.sort_order,
      seoTitle: r.seo_title ?? null,
      seoDescription: r.seo_description ?? null,
      imageAlt: r.image_alt ?? null,
    }),
  );

export const settingsRow = z
  .object({
    accepting_orders: z.boolean(),
    open_time: hhmm,
    close_time: hhmm,
    pickup_enabled: z.boolean(),
    delivery_enabled: z.boolean(),
    delivery_mode: z.enum(['provider', 'manual']).catch('provider'),
    manual_delivery_bands: z.array(z.object({ upToKm: z.number().positive(), feeKobo: z.number().int().positive() })).catch([]),
    delivery_radius_km: z.union([z.number(), z.string()]).transform(Number),
    prep_buffer_min: z.number().int(),
    max_qty_per_item: z.number().int(),
    max_items_per_order: z.number().int(),
    kitchen_address: z.string(),
    kitchen_lat: z.number().nullable(),
    kitchen_lng: z.number().nullable(),
    kitchen_phone: z.string(),
    closed_message: z.string().nullable().optional(),
  })
  .transform(
    (r): StoreSettings => ({
      acceptingOrders: r.accepting_orders,
      openTime: r.open_time,
      closeTime: r.close_time,
      pickupEnabled: r.pickup_enabled,
      deliveryEnabled: r.delivery_enabled,
      deliveryMode: r.delivery_mode,
      manualDeliveryBands: r.manual_delivery_bands,
      deliveryRadiusKm: r.delivery_radius_km,
      prepBufferMin: r.prep_buffer_min,
      maxQtyPerItem: r.max_qty_per_item,
      maxItemsPerOrder: r.max_items_per_order,
      kitchenAddress: r.kitchen_address,
      kitchenLat: r.kitchen_lat,
      kitchenLng: r.kitchen_lng,
      kitchenPhone: r.kitchen_phone,
      closedMessage: r.closed_message ?? null,
    }),
  );
