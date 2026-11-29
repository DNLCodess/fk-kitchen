import localFont from 'next/font/local';

/** Self-hosted brand fonts (Fontshare, ITF Free Font License). */
export const generalSans = localFont({
  src: [
    { path: './fonts/GeneralSans-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/GeneralSans-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/GeneralSans-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-general-sans',
  display: 'swap',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
});

export const cabinetGrotesk = localFont({
  src: [{ path: './fonts/CabinetGrotesk-800.woff2', weight: '800', style: 'normal' }],
  variable: '--font-cabinet-grotesk',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});
