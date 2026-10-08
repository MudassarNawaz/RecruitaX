// src/components/shared/RecordingIndicator.tsx
export const RecordingIndicator = () => (
  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
    <div style={{
      width: 10, height: 10, borderRadius: '50%',
      background: 'var(--danger)',
      animation: 'pulse-scale 1s ease-in-out infinite',
    }} />
    <span style={{
      fontSize: 11, fontWeight: 600, color: 'var(--danger)',
      fontFamily: '"DM Sans", sans-serif',
      letterSpacing: '1.5px', textTransform: 'uppercase',
    }}>
      REC
    </span>
  </div>
);
