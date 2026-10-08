// src/components/ui/CountdownTimer.tsx
import { formatCountdown } from '../../utils/formatters';

interface CountdownTimerProps {
  total: number;
  remaining: number;
  size?: number;
  color?: string;
}

export const CountdownTimer = ({
  total, remaining, size = 160, color = 'var(--cyan)'
}: CountdownTimerProps) => {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  
  // Prevent division by zero
  const safeTotal = total > 0 ? total : 1;
  const progress = remaining / safeTotal;
  const dashArray = progress * circumference;
  const cx = size / 2;
  const cy = size / 2;

  // Add urgent glow if remaining time is critically low (e.g. <= 10s)
  const isUrgent = remaining <= 10 && remaining > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <svg
        width={size} height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={isUrgent ? { filter: `drop-shadow(0 0 12px ${color}60)` } : undefined}
      >
        {/* Background ring */}
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none" stroke="var(--deep)" strokeWidth={strokeWidth}
        />
        {/* Progress ring */}
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          strokeDasharray={`${dashArray} ${circumference}`}
          style={{ transition: 'stroke-dasharray 1s linear, stroke 500ms ease' }}
        />
        {/* Time text */}
        <text
          x={cx} y={cy}
          textAnchor="middle" dominantBaseline="central"
          fill="var(--text-primary)"
          fontFamily='"JetBrains Mono", monospace'
          fontWeight={600}
          fontSize={size >= 140 ? 28 : 20}
        >
          {formatCountdown(remaining)}
        </text>
      </svg>
    </div>
  );
};
