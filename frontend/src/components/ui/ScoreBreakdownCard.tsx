// src/components/ui/ScoreBreakdownCard.tsx
import { ScoreRing } from './ScoreRing';
import { ProgressBar } from './ProgressBar';

interface ScoreBreakdownCardProps {
  finalScore: number;
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  nlpWeight?: number;
  emotionWeight?: number;
  voiceWeight?: number;
}

export const ScoreBreakdownCard = ({
  finalScore, nlpScore, emotionScore, voiceScore,
  nlpWeight = 50, emotionWeight = 25, voiceWeight = 25,
}: ScoreBreakdownCardProps) => (
  <div className="card-glowing" style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
    {/* Final Score Ring */}
    <div style={{ flexShrink: 0 }}>
      <ScoreRing score={finalScore} size={120} label="Final Score" />
    </div>
    {/* Score breakdown bars */}
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* NLP */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: '#8BA3C7', fontFamily: '"DM Sans", sans-serif' }}>NLP Analysis</span>
          <span style={{ fontSize: 11, color: '#3D5A80', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {nlpWeight}%
          </span>
        </div>
        <ProgressBar value={nlpScore} color="cyan" showValue />
      </div>
      {/* Emotion */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: '#8BA3C7', fontFamily: '"DM Sans", sans-serif' }}>Emotion AI</span>
          <span style={{ fontSize: 11, color: '#3D5A80', background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {emotionWeight}%
          </span>
        </div>
        <ProgressBar value={emotionScore} color="violet" showValue />
      </div>
      {/* Voice */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: '#8BA3C7', fontFamily: '"DM Sans", sans-serif' }}>Voice Analysis</span>
          <span style={{ fontSize: 11, color: '#3D5A80', background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {voiceWeight}%
          </span>
        </div>
        <ProgressBar value={voiceScore} color="blue" showValue />
      </div>
    </div>
  </div>
);
