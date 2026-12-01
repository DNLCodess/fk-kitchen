import { useId, type SVGProps } from 'react';
import { LOGO_GROUPS, LOGO_PARTS, LOGO_PART_TRANSFORM, LOGO_RINGS, LOGO_VIEWBOX } from './logo-paths';

const GOLD = '#F2B45F';
const GOLD_LIGHT = '#FFCD7A';
const DISK = '#1B3029';

const partById = Object.fromEntries(LOGO_PARTS.map((p) => [p.id, p]));

function Part({ id }: { id: string }) {
  const p = partById[id];
  return (
    <g data-part={id} className="logo__part">
      <path
        data-shape={id.replace(/-g$/, '')}
        fill={p.fill === 'light' ? GOLD_LIGHT : GOLD}
        transform={LOGO_PART_TRANSFORM}
        d={p.d}
        pathLength={1}
      />
    </g>
  );
}

type LogoProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  size: number;
  /** Accessible name; pass '' to make the logo decorative. */
  title?: string;
  idPrefix?: string;
};

/** The FK Kitchen badge, redrawn as vector with every part addressable via data-part. */
export function Logo({ size, title = 'FK Kitchen', idPrefix, className, ...rest }: LogoProps) {
  const reactId = useId();
  const titleId = `${idPrefix ?? reactId}-logo-title`;
  const decorative = title === '';
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      width={size}
      height={size}
      className={['logo', className].filter(Boolean).join(' ')}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-labelledby={decorative ? undefined : titleId}
      {...rest}
    >
      {!decorative && <title id={titleId}>{title}</title>}
      <circle data-part="disk" cx={805} cy={810} r={500} fill={DISK} />
      <g data-part="rings">
        {LOGO_RINGS.map((r) => (
          <path
            key={r.id}
            data-part={r.id}
            className="logo__ring"
            d={r.d}
            fill="none"
            stroke={GOLD}
            strokeWidth={r.width}
            strokeLinecap="round"
            pathLength={1}
          />
        ))}
      </g>
      <g data-part="laurels">{LOGO_GROUPS.laurels.map((id) => <Part key={id} id={id} />)}</g>
      <g data-part="utensils">{LOGO_GROUPS.utensils.map((id) => <Part key={id} id={id} />)}</g>
      <Part id="hat-g" />
      <g data-part="monogram">{LOGO_GROUPS.monogram.map((id) => <Part key={id} id={id} />)}</g>
      <g data-part="wordmark">{LOGO_GROUPS.wordmark.map((id) => <Part key={id} id={id} />)}</g>
    </svg>
  );
}
