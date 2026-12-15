import { ImageResponse } from 'next/og';
import { OgTemplate } from '@/components/seo/og-template';
import { formatNaira } from '@/lib/money';
import { getMenu, getMenuItem } from '@/server/catalog/menu';

export const alt = 'FK Kitchen moinmoin';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export async function generateStaticParams() {
  return (await getMenu()).map((item) => ({ slug: item.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = await getMenuItem(slug);
  const title = item ? `${item.name} moinmoin` : 'FK Kitchen moinmoin';
  // The default OG font has no ₦ glyph (and the build runs offline), so show "NGN".
  const subtitle = item ? formatNaira(item.priceKobo).replace('₦', 'NGN ') : undefined;
  return new ImageResponse(<OgTemplate title={title} subtitle={subtitle} />, { ...size });
}
