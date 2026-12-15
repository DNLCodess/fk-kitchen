import Link from 'next/link';
import { ShareButton } from '@/components/site/share-button';

/**
 * Shown once an order is delivered or picked up: a Google-review ask (only when
 * the owner has set a review URL), an order-again link, and a share button
 * (§2b). Share and reorder point at the public menu, never the private tracking
 * link.
 */
export function PostDelivery({ shareUrl, reviewUrl }: { shareUrl: string; reviewUrl?: string }) {
  return (
    <div className="mt-6 rounded-2xl border border-line p-4">
      <p className="text-[16px] font-semibold">Enjoyed your moinmoin?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href="/menu"
          className="flex h-11 items-center whitespace-nowrap rounded-xl bg-forest px-4 text-[15px] font-semibold text-white"
        >
          Order again
        </Link>
        <ShareButton url={shareUrl} title="FK Kitchen — moinmoin in Ibadan" />
        {reviewUrl ? (
          <a
            href={reviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 items-center whitespace-nowrap rounded-xl border border-line px-4 text-[15px] font-semibold"
          >
            Leave a Google review
          </a>
        ) : null}
      </div>
    </div>
  );
}
