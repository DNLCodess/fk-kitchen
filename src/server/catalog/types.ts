import type { Kobo } from '@/lib/money';
import type { StoreHoursSettings } from '@/server/store/hours';

export type MenuItem = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceKobo: Kobo;
  imagePath: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  badge: string | null;
  sortOrder: number;
  /** Owner-written Google text and photo description (FR-43); generated when empty. */
  seoTitle?: string | null;
  seoDescription?: string | null;
  imageAlt?: string | null;
};

/** Own-rider prices by straight-line distance from the kitchen pin (FR-30), ascending. */
export type DeliveryBand = { upToKm: number; feeKobo: number };

export type StoreSettings = StoreHoursSettings & {
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  /** 'provider' = a delivery company; 'manual' = the kitchen's own rider (FR-21). */
  deliveryMode: 'provider' | 'manual';
  manualDeliveryBands: DeliveryBand[];
  deliveryRadiusKm: number;
  prepBufferMin: number;
  maxQtyPerItem: number;
  maxItemsPerOrder: number;
  kitchenAddress: string;
  kitchenLat: number | null;
  kitchenLng: number | null;
  kitchenPhone: string;
  /** Shown while ordering is switched off (E36). */
  closedMessage?: string | null;
};
