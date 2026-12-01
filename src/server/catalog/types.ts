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
};
