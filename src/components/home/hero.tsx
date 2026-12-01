import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Roofs } from '@/components/brand/roofs';
import { MenuPhoto } from '@/components/menu/menu-photo';
import { heroLine } from '@/lib/store-copy';
import { DeliveryPickupSwitch } from './delivery-pickup-switch';

export function Hero({
  status,
  isOpen,
  closedLine,
  kitchenAddress,
  prepMinutes,
  heroImage,
  deliveryEnabled = true,
  ownerMessage = null,
}: {
  status: string;
  isOpen: boolean;
  closedLine: string | null;
  kitchenAddress: string;
  prepMinutes: number;
  heroImage: string | null;
  deliveryEnabled?: boolean;
  ownerMessage?: string | null;
}) {
  return (
    <section className="bg-forest text-white">
      <div className="mx-auto max-w-6xl px-[18px] pt-4 md:px-10 md:pt-6">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="FK Kitchen home" className="flex items-center gap-3">
            <span data-logo-target className="block">
              <Logo size={44} title="FK Kitchen" idPrefix="hdr" />
            </span>
          </Link>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[13px] text-white">
            <span aria-hidden className={`h-2 w-2 rounded-full ${isOpen ? 'bg-[#1E9E5A]' : 'bg-[#C5CCC8]'}`} />
            {status}
          </span>
        </header>
        <div className="grid items-end gap-10 md:grid-cols-[1.1fr_1fr]">
          <div className="pb-1 md:pb-8">
            <h1 className="mt-6 mb-3 text-[38px] leading-[0.98] text-white md:text-[64px]">Hot moinmoin from Old Ife Road</h1>
            <p className="mb-4 max-w-md text-[14.5px] leading-relaxed text-[var(--on-forest)] md:text-[17px]">
              {heroLine(closedLine, { delivery: deliveryEnabled, closedMessage: ownerMessage })}
            </p>
            <DeliveryPickupSwitch kitchenAddress={kitchenAddress} prepMinutes={prepMinutes} />
          </div>
          <MenuPhoto
            src={heroImage}
            alt="Moinmoin half-unwrapped from its leaf"
            sizes="(min-width: 768px) 520px, 0px"
            className="hidden h-[340px] rounded-t-3xl md:flex"
          />
        </div>
      </div>
      <Roofs className="mt-4 block h-[46px] w-full md:h-[60px]" />
    </section>
  );
}
