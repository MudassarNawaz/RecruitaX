// src/components/shared/StatusDot.tsx
type DotColor = 'green' | 'cyan' | 'amber' | 'red' | 'muted';

interface StatusDotProps { color?: DotColor; pulse?: boolean; label?: string; }

export const StatusDot = ({ color = 'muted', pulse = false, label }: StatusDotProps) => (
  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    <span
      className={`status-dot dot-${color}${pulse ? ' dot-pulse' : ''}`}
    />
    {label && <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: '"DM Sans", sans-serif' }}>{label}</span>}
  </div>
);
