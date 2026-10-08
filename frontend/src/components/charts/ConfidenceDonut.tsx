// src/components/charts/ConfidenceDonut.tsx
// Confident vs Not Confident split for one interview.
//
// The facial model reports exactly two classes, not seven emotions: DeepFace's
// raw probabilities are collapsed to `p(happy) + p(neutral)` per frame before
// anything reaches this component. Emerald = Confident, amber = Not Confident,
// matching the design system's success / warning tokens.
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { ConfidenceLabel } from '../../types';

const CONFIDENT_COLOR = 'var(--success)';
const NOT_CONFIDENT_COLOR = 'var(--warning)';
const EMPTY_COLOR = 'var(--elevated)';

interface ConfidenceDonutProps {
  confidentPct: number;
  notConfidentPct: number;
  label?: ConfidenceLabel | null;
  /** Overall confidence score shown in the centre; falls back to confidentPct. */
  score?: number | null;
  size?: number;
  /** False when the face was never detected — shows an honest empty ring. */
  available?: boolean;
}

const tooltipStyle = {
  background: 'var(--elevated)',
  border: '1px solid rgba(var(--neutral-rgb),0.08)',
  borderRadius: 10,
  fontSize: 12,
  color: 'var(--text-primary)',
} as const;

export const ConfidenceDonut = ({
  confidentPct,
  notConfidentPct,
  label = null,
  score = null,
  size = 180,
  available = true,
}: ConfidenceDonutProps) => {
  const confident = Math.max(0, Math.min(100, confidentPct));
  const notConfident = Math.max(0, Math.min(100, notConfidentPct));
  const hasData = available && confident + notConfident > 0;

  const data = hasData
    ? [
        { name: 'Confident', value: confident, color: CONFIDENT_COLOR },
        { name: 'Not Confident', value: notConfident, color: NOT_CONFIDENT_COLOR },
      ]
    : [{ name: 'No face detected', value: 100, color: EMPTY_COLOR }];

  const centreValue = hasData ? Math.round(score ?? confident) : null;
  const centreColor = label === 'Confident' ? CONFIDENT_COLOR : NOT_CONFIDENT_COLOR;

  return (
    <div style={{ position: 'relative', width: '100%', height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={size * 0.3}
            outerRadius={size * 0.44}
            paddingAngle={hasData ? 3 : 0}
            dataKey="value"
            startAngle={90}
            endAngle={-270}
            stroke="none"
          >
            {data.map((slice, i) => (
              <Cell key={i} fill={slice.color} />
            ))}
          </Pie>
          {hasData && (
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: any, name: any) => [`${Number(value || 0).toFixed(1)}%`, String(name)]}
            />
          )}
        </PieChart>
      </ResponsiveContainer>

      {/* Centre readout — absolutely positioned so the donut stays responsive */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        {centreValue !== null ? (
          <>
            <span
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: size * 0.19,
                fontWeight: 600,
                color: centreColor,
                lineHeight: 1,
              }}
            >
              {centreValue}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, textAlign: 'center' }}>
              {label ?? '—'}
            </span>
          </>
        ) : (
          <span style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', maxWidth: size * 0.6 }}>
            No face detected
          </span>
        )}
      </div>
    </div>
  );
};
