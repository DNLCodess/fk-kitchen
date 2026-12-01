import { Roofs } from '@/components/brand/roofs';

/** Static shell shown for a moment while the open/closed state is computed for this request. */
export function HomeSkeleton() {
  return (
    <div aria-busy="true">
      <section className="bg-forest">
        <div className="mx-auto max-w-6xl px-[18px] pt-4 pb-2 md:px-10">
          <div className="h-11 w-11 rounded-full bg-white/10" />
          <div className="mt-6 h-20 max-w-md rounded-xl bg-white/10" />
          <div className="mt-4 h-24 max-w-md rounded-xl bg-white/10" />
        </div>
        <Roofs className="mt-4 block h-[46px] w-full" />
      </section>
      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[92px] rounded-2xl bg-soft" />
        ))}
      </div>
    </div>
  );
}
