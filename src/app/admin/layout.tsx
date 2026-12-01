import type { Metadata } from 'next';

export const metadata: Metadata = { title: { default: 'Kitchen', template: '%s | FK Kitchen' }, robots: { index: false, follow: false } };

/** Owner area: phone-first, larger, higher-contrast text (owner UI rules). */
export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return <div className="owner min-h-full bg-white text-ink">{children}</div>;
}
