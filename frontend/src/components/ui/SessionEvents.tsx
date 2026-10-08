import { motion } from 'framer-motion';
import { Activity } from 'lucide-react';
import { fadeInUp } from '../../constants/animations';
import { SESSION_EVENT_LABELS } from '../../types/sessionEvents';
import type { SessionEvent } from '../../types/sessionEvents';
import { LoadingSkeleton } from './LoadingSkeleton';
import { EmptyState } from './EmptyState';

interface SessionEventsProps {
  events: SessionEvent[];
  loading: boolean;
  error: string | null;
}

export function SessionEvents({ events, loading, error }: SessionEventsProps) {
  return <motion.section variants={fadeInUp} className="card" style={{ marginTop: 20, marginBottom: 20 }}>
    <h3 style={{ fontFamily: '"Sora", sans-serif', color: 'var(--text-primary)', fontSize: 16 }}>Session observations — not scored</h3>
    <p style={{ color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.7, marginTop: 8 }}>
      Browser-reported events for contextual review only. They do not establish cheating, attention, confidence, or emotion.
      Device interruptions and page changes can have many causes. Logs may be incomplete or modified by the client; no events does not prove uninterrupted recording.
    </p>
    {loading ? <LoadingSkeleton variant="text" count={3}/> : error
      ? <EmptyState icon={Activity} title="Observations unavailable" description={error}/>
      : events.length === 0
        ? <EmptyState icon={Activity} title="No saved observations" description="Events are captured only during a live interview with observation tracking enabled. Re-running AI analysis cannot recreate past tab, fullscreen or device events. Missing observations do not affect the score."/>
        : <div style={{ maxHeight: 300, overflow: 'auto', marginTop: 14 }}>
          <table style={{ width: '100%', fontSize: 12, textAlign: 'left', borderCollapse: 'collapse' }}>
            <thead style={{ color: 'var(--text-secondary)' }}><tr><th scope="col">Received (local time)</th><th scope="col">Elapsed*</th><th scope="col">Observation</th></tr></thead>
            <tbody>{events.map(event => <tr key={event.eventId} style={{ borderTop: '1px solid var(--border)' }}>
              <td style={{ padding: '10px 8px 10px 0', color: 'var(--text-secondary)' }}>{new Date(event.receivedAt).toLocaleString()}</td>
              <td style={{ fontFamily: '"JetBrains Mono", monospace', color: 'var(--text-secondary)' }}>{(event.elapsedMs / 1000).toFixed(1)}s</td>
              <td style={{ color: 'var(--text-primary)' }}>{SESSION_EVENT_LABELS[event.kind] ?? 'Unknown observation'}</td>
            </tr>)}</tbody>
          </table>
          <p style={{ color: 'var(--text-muted)', marginTop: 8 }}>*Browser time since observation began; received time is recorded by the server. Fullscreen is optional.</p>
        </div>}
  </motion.section>;
}
