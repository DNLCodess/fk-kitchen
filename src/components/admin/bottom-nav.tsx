'use client';

import { BarChart3, ClipboardList, Settings, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/admin/orders', label: 'Orders', Icon: ClipboardList },
  { href: '/admin/menu', label: 'Menu', Icon: UtensilsCrossed },
  { href: '/admin/today', label: 'Today', Icon: BarChart3 },
  { href: '/admin/settings', label: 'Settings', Icon: Settings },
];

/** Within thumb reach on the owner's phone (mockup screens-4). */
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Kitchen" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-[76px] flex-col items-center justify-center gap-1 text-[14px] font-semibold ${active ? 'text-forest' : 'text-[var(--owner-ink-2)]'}`}
              >
                <Icon aria-hidden size={26} strokeWidth={1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
