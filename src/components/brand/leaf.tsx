export type LeafVariant = 'default' | 'gold' | 'current' | 'todo' | 'real';

const BLADE =
  'M5.6 18.4C3.9 12.9 6.9 6.2 13.6 3.9C16.1 3 18.8 2.8 21.3 2.7C21.1 5.6 20.4 8.7 19.1 11.3C16.3 16.9 10.6 20.2 5.6 18.4Z';
const SHADE = 'M5.6 18.4C9.8 14.3 14.7 8.6 21 3C21.1 5.6 20.4 8.7 19.1 11.3C16.3 16.9 10.6 20.2 5.6 18.4Z';
const RIB = 'M5.6 18.4C9.8 14.3 14.7 8.6 20.8 3.2';
const STALK = 'M5.6 18.4L2.4 21.6';
const VEINS =
  'M8.3 15.8C7.4 13.6 7.6 11.4 8.6 9.4M10.9 13.3C10.3 11.2 10.8 9 12.2 7.2M13.4 10.8C13.1 9 13.8 7.3 15.2 5.8M15.8 8.5C15.8 7 16.6 5.6 17.8 4.4' +
  'M8.3 15.8C10.4 16.6 12.8 16.3 14.8 15M10.9 13.3C13 13.9 15.2 13.4 16.9 12M13.4 10.8C15.3 11.1 17.1 10.4 18.4 9M15.8 8.5C17.4 8.6 18.8 7.8 19.8 6.6';

const COLORS: Record<LeafVariant, { blade: string; vein: string; shade: number; outline?: boolean }> = {
  default: { blade: 'var(--forest)', vein: '#8FB79B', shade: 0.18 },
  gold: { blade: 'var(--gold-deep)', vein: '#FBE3B5', shade: 0.18 },
  current: { blade: 'var(--gold)', vein: '#B8862F', shade: 0.15 },
  todo: { blade: 'none', vein: '#C5CCC8', shade: 0, outline: true },
  real: { blade: 'var(--leaf-1)', vein: 'var(--leaf-vein)', shade: 0.35 },
};

/** The moinmoin leaf: pointed tip, stalk, curved midrib; side veins only on the large 'real' variant. */
export function Leaf({ variant = 'default', size = 20, className }: { variant?: LeafVariant; size?: number; className?: string }) {
  const c = COLORS[variant];
  return (
    <span className={['leaf', `leaf--${variant}`, className].filter(Boolean).join(' ')} style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" style={{ overflow: 'visible' }}>
        <path d={STALK} stroke={c.vein} strokeWidth={variant === 'real' ? 0.7 : 1} strokeLinecap="round" fill="none" />
        <path d={BLADE} fill={c.blade} stroke={c.outline ? c.vein : undefined} strokeWidth={c.outline ? 1.2 : undefined} />
        {c.shade > 0 && <path d={SHADE} fill={variant === 'real' ? '#14301F' : '#000'} opacity={c.shade} />}
        {variant === 'real' && (
          <path className="leaf__vein" d={VEINS} stroke={c.vein} strokeWidth={0.45} opacity={0.8} fill="none" strokeLinecap="round" />
        )}
        <path d={RIB} stroke={c.vein} strokeWidth={variant === 'real' ? 0.7 : 1} strokeLinecap="round" fill="none" />
      </svg>
    </span>
  );
}
