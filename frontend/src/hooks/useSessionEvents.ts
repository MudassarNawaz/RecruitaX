import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { interviewsApi } from '../api/interviews.api';
import type { SessionEvent, SessionEventInput, SessionEventKind } from '../types/sessionEvents';

// Best-effort browser observations, not surveillance or proof of misconduct.
// Never collect URLs, other tab content, keystrokes, or biometric inferences.
export function useSessionEventRecorder(interviewId?: string) {
  const queue = useRef<SessionEventInput[]>([]);
  const session = useRef('');
  const origin = useRef<number | null>(null);
  const detach = useRef<(() => void) | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const count = useRef(0);
  const warned = useRef(false);

  const warn = useCallback(() => {
    if (warned.current) return;
    warned.current = true;
    toast.error('Some session observations could not be saved. Your interview answers are submitted separately.');
  }, []);

  const record = useCallback((kind: SessionEventKind) => {
    if (!detach.current || origin.current === null) return;
    if (count.current >= 1000) { warn(); return; }
    count.current += 1;
    queue.current.push({ eventId: crypto.randomUUID(), kind,
      elapsedMs: Math.min(86400000, Math.max(0, Math.round(performance.now() - origin.current))) });
  }, [warn]);

  const flush = useCallback((): Promise<boolean> => {
    if (running.current) return running.current;
    if (!interviewId || !session.current) return Promise.resolve(true);
    const task = (async () => {
      try {
        while (queue.current.length) {
          const batch = queue.current.slice(0, 20);
          await interviewsApi.recordEvents(interviewId, session.current, batch);
          queue.current.splice(0, batch.length);
        }
        return true;
      } catch {
        warn(); // Keep the same event IDs for a later, idempotent retry.
        return false;
      }
    })();
    running.current = task;
    void task.finally(() => { running.current = null; });
    return task;
  }, [interviewId, warn]);

  const start = useCallback((stream: MediaStream, sessionId: string) => {
    detach.current?.();
    session.current = sessionId;
    origin.current ??= performance.now();
    const cleanups: Array<() => void> = [];
    const listen = (target: EventTarget, name: string, handler: () => void) => {
      target.addEventListener(name, handler);
      cleanups.push(() => target.removeEventListener(name, handler));
    };
    const visibility = () => { record(document.hidden ? 'page_hidden' : 'page_visible'); void flush(); };
    let wasFullscreen = Boolean(document.fullscreenElement);
    const fullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      if (active !== wasFullscreen) record(active ? 'fullscreen_entered' : 'fullscreen_exited');
      wasFullscreen = active;
      void flush();
    };
    listen(document, 'visibilitychange', visibility);
    listen(document, 'fullscreenchange', fullscreen);
    listen(window, 'online', () => { void flush(); });
    for (const track of stream.getTracks()) {
      const device = track.kind === 'video' ? 'camera' : 'microphone';
      for (const [name, suffix] of [['mute', 'muted'], ['unmute', 'unmuted'], ['ended', 'disconnected']] as const) {
        listen(track, name, () => { record(`${device}_${suffix}`); void flush(); });
      }
    }
    const timer = window.setInterval(() => { void flush(); }, 5000);
    cleanups.push(() => window.clearInterval(timer));
    detach.current = () => cleanups.forEach(cleanup => cleanup());
    record('session_observation_started');
    visibility();
    if (wasFullscreen) record('fullscreen_entered');
  }, [flush, record]);

  const stop = useCallback(async () => {
    record('session_observation_stopped');
    detach.current?.();
    detach.current = null;
    // If an older batch is still in flight, flush any events queued after it.
    if (running.current) await running.current;
    return flush();
  }, [record, flush]);

  useEffect(() => () => {
    detach.current?.();
    detach.current = null;
    // Navigation/closing the browser may lose the final unsent batch. Never
    // claim this client-generated log is complete or tamper-proof.
  }, []);

  return { start, stop, record };
}

export function useSessionEvents(interviewId?: string | null, interviewStatus?: string | null) {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setEvents([]);
    setError(null);
    if (!interviewId) { setLoading(false); return; }
    setLoading(true);
    interviewsApi.getEvents(interviewId)
      .then(({ data }) => { if (!cancelled) setEvents(data); })
      .catch(() => {
        if (!cancelled) {
          setError('Session observations could not be loaded.');
          toast.error('Session observations could not be loaded.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [interviewId, interviewStatus]);
  return { events, loading, error };
}
