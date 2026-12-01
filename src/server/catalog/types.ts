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

export type StoreSettings = StoreHoursSettings & {
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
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
