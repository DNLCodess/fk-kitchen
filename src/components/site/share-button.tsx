'use client';

import { useState } from 'react';

/**
 * Share a link via the Web Share API, falling back to copying it (NFR-COST: no
 * third-party SDK). A relative `url` is resolved against the current origin.
 */
export function ShareButton({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const onShare = async () => {
    const absolute = typeof window !== 'undefined' ? new URL(url, window.location.origin).toString() : url;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, url: absolute });
        return;
      }
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // the user cancelled, or permission was denied — nothing to do
    }
  };

  return (
    <button
      type="button"
      onClick={onShare}
      className="flex h-11 items-center whitespace-nowrap rounded-xl border border-line px-4 text-[15px] font-semibold"
    >
      {copied ? 'Link copied' : 'Share'}
    </button>
  );
}
