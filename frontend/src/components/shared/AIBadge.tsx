// src/components/shared/AIBadge.tsx
export const AIBadge = ({ label = 'AI Powered' }: { label?: string }) => (
  <span style={{
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '4px 10px', borderRadius: 20,
    background: 'rgba(0,212,255,0.08)',
    border: '1px solid rgba(0,212,255,0.20)',
    color: 'var(--cyan)',
    fontSize: 11, fontWeight: 600,
    fontFamily: '"DM Sans", sans-serif',
    letterSpacing: '0.5px',
    whiteSpace: 'nowrap',
  }}>
    <span style={{ fontSize: 10 }}>⬡</span>
    {label}
  </span>
);
