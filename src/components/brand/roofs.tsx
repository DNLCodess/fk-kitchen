// Ibadan's rusty corrugated roofs: FK Kitchen's signature graphic under the hero.
const SHAPES: Array<[x: number, w: number, top: number]> = [
  [0, 64, 26], [52, 70, 16], [110, 58, 30], [160, 76, 12], [222, 60, 24], [272, 50, 18], [312, 60, 28],
];
const BASE = 46;

export function Roofs({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 372 46" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {SHAPES.map(([x, w, top]) => {
        const peak = x + w / 2;
        const eave = top + 16;
        const ribs = [];
        for (let i = 1; i < Math.floor(w / 6); i++) {
          const lx = x + i * 6;
          const y1 = top + (Math.abs(lx - peak) / (w / 2)) * 16;
          ribs.push(<line key={lx} x1={lx} y1={y1.toFixed(1)} x2={lx} y2={eave + 3} stroke="#6E3A20" strokeWidth={1} />);
        }
        return (
          <g key={x}>
            <path d={`M${x} ${BASE}V${eave}L${peak} ${top}L${x + w} ${eave}V${BASE}Z`} fill="var(--rust)" />
            {ribs}
            <rect x={x} y={eave} width={w} height={3} fill="var(--rust-2)" />
          </g>
        );
      })}
    </svg>
  );
}
