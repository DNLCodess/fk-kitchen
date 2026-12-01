import type { Health } from '@/server/admin/summary-rules';

export function HealthPanel({ health }: { health: Health }) {
  return (
    <section aria-label="System check" className="rounded-2xl border-[1.5px] border-line p-4">
      <h2 className="mb-3 text-[20px]">System check</h2>
      <ul className="space-y-2.5 text-[17px]">
        {health.lines.map((l) => (
          <li key={l.text} data-ok={l.ok} className="flex gap-3">
            <span aria-hidden className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${l.ok ? 'bg-[var(--ok)]' : 'bg-[var(--danger)]'}`} />
            <span className={l.ok ? '' : 'font-semibold text-[var(--danger)]'}>{l.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
