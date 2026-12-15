/**
 * FAQ list built on native <details>/<summary>: accessible and keyboard-operable
 * with zero client JS, and every question and answer is in the server HTML so
 * crawlers (and the FAQPage rich result) see it (NFR-P1, §2b).
 */
export function FaqAccordion({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="mt-4 divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.q} className="group py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-semibold">
            {item.q}
            <span aria-hidden className="text-ink-2 transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
