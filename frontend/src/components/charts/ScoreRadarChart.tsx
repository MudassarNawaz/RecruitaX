// src/components/charts/ScoreRadarChart.tsx
// Three-axis view of the modality scores that make up the final score.
//
// Axes are the proposal's three modalities — NLP, facial confidence, vocal
// delivery. A modality the AI could not measure is plotted at 0 but flagged in
// the caption, so an unmeasured signal is never read as a poor one.
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Tooltip } from 'recharts';

interface ScoreRadarChartProps {
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  /** Modality keys the AI could not measure, e.g. ['emotion']. */
  unavailable?: string[];
  height?: number;
}

const tooltipStyle = {
  background: 'var(--elevated)',
  border: '1px solid rgba(var(--neutral-rgb),0.08)',
  borderRadius: 10,
  fontSize: 12,
  color: 'var(--text-primary)',
} as const;

export const ScoreRadarChart = ({
  nlpScore,
  emotionScore,
  voiceScore,
  unavailable = [],
  height = 240,
}: ScoreRadarChartProps) => {
  const data = [
    { axis: 'Content', key: 'nlp', value: nlpScore },
    { axis: 'Confidence', key: 'emotion', value: emotionScore },
    { axis: 'Delivery', key: 'voice', value: voiceScore },
  ];

  const missing = data.filter(d => unavailable.includes(d.key)).map(d => d.axis);

  return (
    <div>
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="72%">
            <PolarGrid stroke="rgba(var(--neutral-rgb),0.08)" />
            <PolarAngleAxis
              dataKey="axis"
              tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontFamily: '"DM Sans", sans-serif' }}
            />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              dataKey="value"
              stroke="var(--cyan)"
              fill="var(--cyan)"
              fillOpacity={0.22}
              strokeWidth={2}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: any) => [`${Math.round(Number(value || 0))}/100`, 'Score']}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      {missing.length > 0 && (
        <p style={{ fontSize: 11, color: 'var(--warning)', textAlign: 'center', marginTop: 4 }}>
          {missing.join(' and ')} could not be measured for this interview.
        </p>
      )}
    </div>
  );
};
