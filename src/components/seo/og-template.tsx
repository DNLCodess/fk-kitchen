/**
 * The shared 1200×630 Open Graph image layout (FR-42), rendered by `next/og`.
 * Satori-compatible: plain elements with inline styles only, and `display: flex`
 * on every element that has more than one child. Brand background, no photo —
 * reliable even when an item has no photo yet.
 */
export function OgTemplate({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#1B3029',
        color: '#ffffff',
        padding: '80px',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', fontSize: 34, color: '#F7C877', letterSpacing: 2 }}>FK KITCHEN</div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>{title}</div>
        {subtitle ? <div style={{ display: 'flex', fontSize: 44, color: '#F7C877', marginTop: 20 }}>{subtitle}</div> : null}
      </div>
      <div style={{ display: 'flex', fontSize: 30, color: '#C9D6CF' }}>Moinmoin in Ibadan, Old Ife Road</div>
    </div>
  );
}
