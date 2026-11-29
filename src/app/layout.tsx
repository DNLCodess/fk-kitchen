import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LogoIntro } from '@/components/brand/logo-intro';
import { INTRO_BOOT_SCRIPT } from '@/lib/intro';

export const metadata: Metadata = {
  title: { default: 'FK Kitchen — Moinmoin Alakowe, Ibadan', template: '%s | FK Kitchen' },
  description:
    'Order hot moinmoin from FK Kitchen, Old Ife Road, Ibadan. Steamed in leaves the Ibadan way. Delivery across Ibadan or pickup.',
};

export const viewport: Viewport = { themeColor: '#1B3029' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-NG" className="h-full" suppressHydrationWarning>
      <head>
        {/* Decides before first paint whether the opening animation plays (once per visit). */}
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
        <link rel="preconnect" href="https://api.fontshare.com" />
        {/* Fontshare serves one family per request. Self-hosting is pending owner approval. */}
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@800&display=swap" />
      </head>
      <body className="min-h-full flex flex-col">
        <LogoIntro />
        {children}
      </body>
    </html>
  );
}
