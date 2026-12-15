import { ImageResponse } from 'next/og';
import { OgTemplate } from '@/components/seo/og-template';

export const alt = 'FK Kitchen — hot moinmoin in Ibadan';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(<OgTemplate title="Hot moinmoin, the Ibadan way" subtitle="Delivery across Ibadan or pickup" />, {
    ...size,
  });
}
