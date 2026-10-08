// src/components/ui/ScoreRing.tsx
import { useEffect, useRef } from 'react';
import { getScoreColor } from '../../utils/scoreHelpers';

interface ScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  animated?: boolean;
}

export const ScoreRing = ({
  score, size = 100, strokeWidth = 8, label, animated = true,
}: ScoreRingProps) => {
  const circleRef = useRef<SVGCircleElement>(null);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const color = getScoreColor(score);
  const cx = size / 2;
  const cy = size / 2;

  useEffect(() => {
    if (!circleRef.current || !animated) return;
    const targetDash = (score / 100) * circumference;
    // Start from 0
    circleRef.current.style.strokeDasharray = `0 ${circumference}`;
    const timeout = setTimeout(() => {
      if (circleRef.current) {
        circleRef.current.style.transition = 'stroke-dasharray 1000ms ease-out';
        circleRef.current.style.strokeDasharray = `${targetDash} ${circumference}`;
      }
    }, 100);
    return () => clearTimeout(timeout);
  }, [score, circumference, animated]);

  const fontSize = size >= 140 ? 28 : size >= 100 ? 22 : 14;
  const subFontSize = size >= 140 ? 14 : size >= 100 ? 11 : 9;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background ring */}
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke="var(--deep)"
          strokeWidth={strokeWidth}
        />
        {/* Score ring */}
        <circle
          ref={circleRef}
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          strokeDasharray={animated ? `0 ${circumference}` : `${(score / 100) * circumference} ${circumference}`}
        />
        {/* Score text */}
        <text
          x={cx} y={cy - 4}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-primary)"
          fontFamily='"JetBrains Mono", monospace'
          fontWeight={600}
          fontSize={fontSize}
        >
          {score}
        </text>
        {/* /100 */}
        <text
          x={cx} y={cy + fontSize * 0.75}
          textAnchor="middle"
          fill="var(--text-muted)"
          fontFamily='"DM Sans", sans-serif'
          fontSize={subFontSize}
        >
          /100
        </text>
      </svg>
      {label && (
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: '"DM Sans", sans-serif' }}>
          {label}
        </span>
      )}
    </div>
  );
};
