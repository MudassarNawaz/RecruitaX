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
  contentOnly?: boolean;
}

export const ScoreBreakdownCard = ({
  finalScore, nlpScore, emotionScore, voiceScore,
  nlpWeight = 50, emotionWeight = 25, voiceWeight = 25,
  contentOnly = false,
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
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: '"DM Sans", sans-serif' }}>NLP Analysis</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {contentOnly ? 100 : nlpWeight}%
          </span>
        </div>
        <ProgressBar value={nlpScore} color="cyan" showValue />
      </div>
      {contentOnly && <p style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Experimental content relevance only. Facial and vocal confidence are not assessed. HR review is required.</p>}
      {!contentOnly && <>
      {/* Emotion */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: '"DM Sans", sans-serif' }}>Emotion AI</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {emotionWeight}%
          </span>
        </div>
        <ProgressBar value={emotionScore} color="violet" showValue />
      </div>
      {/* Voice */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: '"DM Sans", sans-serif' }}>Voice Analysis</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.15)', borderRadius: 12, padding: '2px 8px' }}>
            {voiceWeight}%
          </span>
        </div>
        <ProgressBar value={voiceScore} color="blue" showValue />
      </div>
      </>}
    </div>
  </div>
);
