import type { RecordingDiagnostics as DiagnosticData } from '../../types';

interface RecordingDiagnosticsProps { data?: DiagnosticData | null }
const value = (number: number | null | undefined, unit = '') => number == null ? 'Not measured' : `${number}${unit}`;
export function RecordingDiagnostics({ data }: RecordingDiagnosticsProps) {
  if (!data) return null;
  return <section style={{ marginTop: 14, padding: 14, background: 'var(--deep)', border: '1px solid var(--border)', borderRadius: 10 }}>
    <h4 style={{ color: 'var(--text-primary)', fontSize: 13, marginBottom: 8 }}>Recording diagnostics — not scored</h4>
    <p style={{ color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.8 }}>
      {data.audio.available ? <>Detected words: {value(data.audio.word_count)} · Rate: {value(data.audio.words_per_minute, ' words/min')} · Pauses ≥0.5s: {value(data.audio.pause_count)} ({value(data.audio.pause_seconds, 's')})<br/>
        Audio level: {value(data.audio.rms_dbfs, ' dBFS')} · Clipped samples: {value(data.audio.clipped_samples_pct, '%')} · Language: {data.audio.language || 'Unknown'}</> : data.audio.reason || 'Audio diagnostics unavailable.'}
      <br/>{data.video.available ? <>Decoded samples: {value(data.video.sampled_frames)} · Mean brightness: {value(data.video.mean_brightness_pct, '%')}</> : data.video.reason || 'Video diagnostics unavailable.'}
      {data.audio.available && data.audio.pitch && <><br/>{data.audio.pitch.available
        ? <>Estimated pitch: {value(data.audio.pitch.median_hz, ' Hz')} · Typical range (10th–90th percentile): {value(data.audio.pitch.p10_hz)}–{value(data.audio.pitch.p90_hz, ' Hz')}</>
        : data.audio.pitch.reason || 'Pitch not measured.'}</>}
      {data.audio.available && data.audio.fluency && <><br/>{data.audio.fluency.available
        ? <>Pause/filler heuristic: {value(data.audio.fluency.score, '/100')} · Detected English filler terms: {value(data.audio.fluency.filler_count)} ({value(data.audio.fluency.fillers_per_100_words, ' per 100 words')}) · Pause share: {value(data.audio.fluency.pause_ratio == null ? null : Math.round(data.audio.fluency.pause_ratio * 100), '%')}</>
        : data.audio.fluency.reason || 'Fluency not measured.'}</>}
    </p>
    <p style={{ color: 'var(--text-secondary)', fontSize: 11, marginTop: 8 }}>Word rate uses total recording duration; pauses use transcript timestamps. Transcription may omit fillers, and matched terms may be meaningful words. The pause/filler heuristic is not a validated fluency rating. Pitch describes the signal, not confidence. Video brightness uses at most three samples, not continuous camera monitoring. None of these diagnostics affects the content score.</p>
  </section>;
}
