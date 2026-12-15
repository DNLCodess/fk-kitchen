import Link from 'next/link';
import { Logo } from '@/components/brand/logo';

const NAV = [
  { href: '/menu', label: 'Menu' },
  { href: '/about', label: 'About' },
  { href: '/delivery', label: 'Delivery' },
  { href: '/faq', label: 'FAQ' },
  { href: '/track', label: 'Track an order' },
];

/** Shared marketing header. Server component, zero client JS. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <nav aria-label="Primary" className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 md:px-10">
        <Link href="/" aria-label="FK Kitchen home" className="flex items-center gap-2">
          <Logo size={36} title="" />
          <span className="font-display text-lg font-extrabold tracking-tight">FK Kitchen</span>
        </Link>
        <ul className="ml-auto flex items-center gap-0.5 overflow-x-auto">
          {NAV.map((n) => (
            <li key={n.href}>
              <Link
                href={n.href}
                className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-2.5 text-[15px] text-ink-2 transition-colors hover:text-ink md:px-3"
              >
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
