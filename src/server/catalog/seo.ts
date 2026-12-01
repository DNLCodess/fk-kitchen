import { formatNaira } from '@/lib/money';
import { withFullStop } from '@/lib/store-copy';

type SeoSource = { name: string; description: string | null; priceKobo: number; seoTitle?: string | null; seoDescription?: string | null };

/** The owner's own Google title, or one generated from the item (FR-43). */
export function seoTitle(item: SeoSource): string {
  return item.seoTitle?.trim() || `${item.name} moinmoin, ${formatNaira(item.priceKobo)}`;
}

export function seoDescription(item: SeoSource): string {
  if (item.seoDescription?.trim()) return item.seoDescription.trim();
  const desc = item.description ? `${withFullStop(item.description)} ` : '';
  return `${item.name} moinmoin from FK Kitchen, Old Ife Road, Ibadan. ${desc}Order for delivery or pickup.`;
}
