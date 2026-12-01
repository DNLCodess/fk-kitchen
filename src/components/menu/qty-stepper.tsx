'use client';

export function QtyStepper({
  name,
  quantity,
  max,
  min = 0,
  onChange,
  size = 'md',
}: {
  name: string;
  quantity: number;
  max: number;
  /** Decrease is disabled at this quantity (0 lets the line be removed). */
  min?: number;
  onChange: (q: number) => void;
  size?: 'md' | 'lg';
}) {
  const box = size === 'lg' ? 'h-12 w-12 text-xl' : 'h-10 w-10 text-lg';
  return (
    <div className="inline-flex shrink-0 items-center rounded-xl border-[1.5px] border-line bg-white">
      <button
        type="button"
        className={`${box} flex items-center justify-center rounded-l-xl text-forest disabled:text-ink-2/40`}
        aria-label={`Decrease ${name}`}
        disabled={quantity <= min}
        onClick={() => onChange(quantity - 1)}
      >
        −
      </button>
      <span className="min-w-7 text-center text-[15px] font-semibold tabular-nums" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        className={`${box} flex items-center justify-center rounded-r-xl text-forest disabled:text-ink-2/40`}
        aria-label={`Increase ${name}`}
        disabled={quantity >= max}
        onClick={() => onChange(quantity + 1)}
      >
        +
      </button>
    </div>
  );
}
