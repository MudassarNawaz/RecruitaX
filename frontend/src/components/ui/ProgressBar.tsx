// src/components/ui/ProgressBar.tsx
import { useEffect, useRef } from 'react';

interface ProgressBarProps {
  value: number;
  color?: 'cyan' | 'violet' | 'blue' | 'green' | 'amber' | 'red';
  label?: string;
  showValue?: boolean;
  animated?: boolean;
  height?: number;
}

const colorMap: Record<string, string> = {
  cyan:   'var(--cyan)',
  violet: 'var(--violet)',
  blue:   'var(--interactive)',
  green:  'var(--success)',
  amber:  'var(--warning)',
  red:    'var(--danger)',
};

export const ProgressBar = ({
  value, color = 'cyan', label, showValue = false,
  animated = true, height = 6,
}: ProgressBarProps) => {
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fillRef.current || !animated) return;
    fillRef.current.style.width = '0%';
    const timeout = setTimeout(() => {
      if (fillRef.current) {
        fillRef.current.style.transition = 'width 800ms ease';
        fillRef.current.style.width = `${Math.min(100, Math.max(0, value))}%`;
      }
    }, 100);
    return () => clearTimeout(timeout);
  }, [value, animated]);

  return (
    <div style={{ width: '100%' }}>
      {(label || showValue) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          {label && (
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: '"DM Sans", sans-serif' }}>
              {label}
            </span>
          )}
          {showValue && (
            <span style={{
              fontSize: 12, fontFamily: '"JetBrains Mono", monospace',
              fontWeight: 600, color: colorMap[color],
            }}>
              {value}%
            </span>
          )}
        </div>
      )}
      <div className="progress-track" style={{ height }}>
        <div
          ref={fillRef}
          className={`progress-fill progress-${color}`}
          style={{ width: animated ? '0%' : `${Math.min(100, value)}%` }}
        />
      </div>
    </div>
  );
};
