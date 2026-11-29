import { Logo } from '@/components/brand/logo';
import { formatPhoneForDisplay, whatsappLink } from '@/lib/phone';

const hour = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'pm' : 'am'}`;
};

/** Same name, address and phone on every page (local SEO). */
export function SiteFooter({ address, phone, openTime, closeTime }: { address: string; phone: string; openTime: string; closeTime: string }) {
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  return (
    <footer className="bg-forest-ink pb-28 text-[14px] leading-7 text-[var(--on-forest)]">
      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 md:grid-cols-[1.2fr_1fr_1fr_1fr] md:px-10">
        <div>
          <Logo size={56} title="" />
          <p className="mt-2">Moinmoin Alakowe. Taste the real Ibadan moinmoin.</p>
        </div>
        <address className="not-italic">
          <b className="block text-white">Visit</b>
          {address}
          <br />
          <a href={maps} className="underline" target="_blank" rel="noopener noreferrer">
            Get directions
          </a>
        </address>
        <div>
          <b className="block text-white">Hours</b>
          Every day, {hour(openTime)} to {hour(closeTime)}
        </div>
        <div>
          <b className="block text-white">Contact</b>
          <a href={whatsappLink(phone)} className="underline">
            WhatsApp {formatPhoneForDisplay(phone)}
          </a>
          <br />
          Payments secured by Paystack
        </div>
      </div>
    </footer>
  );
}
