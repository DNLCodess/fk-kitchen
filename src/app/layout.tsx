import type { Metadata, Viewport } from 'next';
import './globals.css';
import { cabinetGrotesk, generalSans } from './fonts';
import { LogoIntro } from '@/components/brand/logo-intro';
import { INTRO_BOOT_SCRIPT } from '@/lib/intro';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { serverEnv } from '@/lib/env';
import { BUSINESS, absoluteUrl } from '@/lib/site';

const verification = serverEnv().siteVerification;

export const metadata: Metadata = {
  metadataBase: new URL(absoluteUrl('/')),
  title: { default: 'FK Kitchen — Moinmoin Alakowe, Ibadan', template: '%s | FK Kitchen — Moinmoin in Ibadan' },
  description:
    'Order hot moinmoin from FK Kitchen, Old Ife Road, Ibadan. Steamed in leaves the Ibadan way. Delivery across Ibadan or pickup.',
  openGraph: {
    type: 'website',
    siteName: BUSINESS.name,
    locale: 'en_NG',
    url: '/',
  },
  twitter: { card: 'summary_large_image' },
  ...(verification.google || verification.bing
    ? {
        verification: {
          ...(verification.google ? { google: verification.google } : {}),
          ...(verification.bing ? { other: { 'msvalidate.01': verification.bing } } : {}),
        },
      }
    : {}),
};

export const viewport: Viewport = { themeColor: '#1B3029' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-NG" className={`h-full ${generalSans.variable} ${cabinetGrotesk.variable}`} suppressHydrationWarning>
      <head>
        {/* Decides before first paint whether the opening animation plays (once per visit). */}
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LogoIntro />
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
