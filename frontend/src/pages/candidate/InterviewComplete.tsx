// src/pages/candidate/InterviewComplete.tsx
import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle, ArrowRight, Star, AlertTriangle, Loader2 } from 'lucide-react';
import { staggerContainer, fadeInUp, scaleIn } from '../../constants/animations';
import { useAuthStore } from '../../store/authStore';
import { interviewsApi } from '../../api/interviews.api';
import type { AnalysisState } from '../../types';

/** Canonical pipeline stages — the backend reports done-ness against these names. */
const STEP_DESCRIPTIONS: Record<string, string> = {
  'NLP Analysis': 'Transcribing answers and comparing them with the role reference answers',
  'Final Scoring': 'Preparing an advisory content score for HR review',
};

const DEFAULT_STEPS = Object.keys(STEP_DESCRIPTIONS).map(name => ({ name, done: false }));

/** Poll interval while analysis is running — the WebSocket is the fast path. */
const POLL_MS = 4000;

export default function InterviewComplete() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const token = useAuthStore(state => state.token);

  const [analysisStatus, setAnalysisStatus] = useState<AnalysisState>('queued');
  const [stage, setStage] = useState<string>('Queued for analysis');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [steps, setSteps] = useState(DEFAULT_STEPS);

  const isComplete = analysisStatus === 'completed';
  const isFailed = analysisStatus === 'failed';
  const settled = isComplete || isFailed;

  // Held in a ref so the WebSocket handler can stop the poller on completion
  // without being re-created on every status change.
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  // Polling is the source of truth: it works even if the socket never connects,
  // and it recovers state when the candidate reloads this page.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const { data } = await interviewsApi.getStatus(id);
        if (cancelled) return;

        setAnalysisStatus(data.analysisStatus);
        setProgress(Number(data.progress) || 0);
        setError(data.error ?? null);
        setFinalScore(data.finalScore ?? null);
        if (data.stage) setStage(data.stage);
        if (Array.isArray(data.steps) && data.steps.length > 0) setSteps(data.steps);

        // Keep polling failed runs: HR may retry while this screen is open,
        // including after the notification socket has disconnected.
        if (data.analysisStatus === 'completed') stopPolling();
      } catch {
        // Transient failure — the next tick retries rather than showing an error.
      }
    };

    fetchStatus();
    pollRef.current = setInterval(fetchStatus, POLL_MS);
    return () => { cancelled = true; stopPolling(); };
  }, [id]);

  // WebSocket gives immediate per-answer progress; polling still backs it up.
  useEffect(() => {
    if (!user || !token) return;
    const base = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${base}/ws/notifications/${user.userId}`);
      ws.onopen = () => ws.send(JSON.stringify({ type: 'authenticate', token }));
    } catch {
      return; // Polling already covers this.
    }

    ws.onmessage = event => {
      try {
        const data = JSON.parse(event.data);
        if (data.interviewId && id && data.interviewId !== id) return;

        if (data.type === 'ai_processing_progress' || data.type === 'ai_processing_started') {
          setAnalysisStatus('running');
          setError(null);
          setFinalScore(null);
          if (data.stage) setStage(data.stage);
          if (typeof data.progress === 'number') setProgress(data.progress);
          if (Array.isArray(data.steps)) setSteps(data.steps);
        } else if (data.type === 'ai_processing_complete') {
          setAnalysisStatus('completed');
          setProgress(100);
          setStage('Analysis complete');
          setSteps(prev => prev.map(s => ({ ...s, done: true })));
          if (typeof data.score === 'number') setFinalScore(data.score);
          stopPolling();
        } else if (data.type === 'ai_processing_failed') {
          setAnalysisStatus('failed');
          setError(data.error || data.message || 'Analysis failed. Your recruiter can retry the saved answers.');
        }
      } catch {
        // Ignore malformed frames.
      }
    };

    return () => { ws.onopen = null; ws.onmessage = null; ws.close(); };
  }, [user, token, id]);

  const headline = isFailed
    ? 'AI ANALYSIS COULD NOT COMPLETE'
    : isComplete
      ? 'AI ANALYSIS COMPLETE'
      : `AI ANALYSIS IN PROGRESS · ${Math.round(progress)}%`;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, position: 'relative', overflow: 'hidden' }}>
      {/* Background glow */}
      <div style={{ position: 'absolute', width: 500, height: 500, background: 'radial-gradient(circle, rgba(16,185,129,0.08) 0%, transparent 70%)', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} />

      <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ textAlign: 'center', maxWidth: 520, width: '100%', position: 'relative', zIndex: 1 }}>
        {/* Logo */}
        <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 48 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />
          <span style={{ fontFamily: '"Sora",sans-serif', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>Recruita<span style={{ color: 'var(--cyan)' }}>X</span></span>
        </motion.div>

        {/* Success Icon */}
        <motion.div variants={scaleIn} style={{ marginBottom: 32 }}>
          <div style={{
            width: 100, height: 100, borderRadius: '50%',
            background: isFailed ? 'rgba(245,158,11,0.10)' : 'rgba(16,185,129,0.10)',
            border: `2px solid ${isFailed ? 'rgba(245,158,11,0.30)' : 'rgba(16,185,129,0.30)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto',
            boxShadow: `0 0 40px ${isFailed ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)'}`,
          }}>
            {isFailed
              ? <AlertTriangle size={52} color="var(--warning)" />
              : <CheckCircle size={52} color="var(--success)" />}
          </div>
        </motion.div>

        {/* Text */}
        <motion.div variants={fadeInUp} style={{ marginBottom: 32 }}>
          <h1 style={{ fontFamily: '"Sora",sans-serif', fontSize: 32, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>Interview Complete! 🎉</h1>
          {isFailed ? (
            <>
              <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 8 }}>
                Your answers were saved, but the AI analysis did not finish.
              </p>
              <p style={{ fontSize: 13, color: 'var(--warning)' }}>{error || 'Your recruiter can re-run the analysis.'}</p>
            </>
          ) : isComplete ? (
            <>
              <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 8 }}>
                Your responses have been analyzed. Your results are ready to view.
              </p>
              {finalScore !== null && (
                <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 26, fontWeight: 600, color: 'var(--success)' }}>
                  {Number(finalScore).toFixed(1)}<span style={{ fontSize: 14, color: 'var(--text-muted)' }}> / 100</span>
                </p>
              )}
            </>
          ) : (
            <>
              <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 8 }}>
                Your responses have been submitted and are now being analyzed by our AI system.
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                This takes a few minutes. You can safely leave this page — we'll notify you when it's ready.
              </p>
            </>
          )}
        </motion.div>

        {/* Processing Steps */}
        <motion.div variants={fadeInUp} className="card" style={{ textAlign: 'left', marginBottom: 28 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500, letterSpacing: '0.5px', marginBottom: 4 }}>{headline}</p>
          {!settled && (
            <p style={{ fontSize: 12, color: 'var(--cyan)', marginBottom: 14 }}>{stage}</p>
          )}
          {settled && <div style={{ height: 10 }} />}

          {/* Progress rail */}
          {!settled && (
            <div style={{ height: 4, background: 'rgba(var(--neutral-rgb),0.06)', borderRadius: 2, marginBottom: 16, overflow: 'hidden' }}>
              <motion.div
                animate={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
                transition={{ duration: 0.5 }}
                style={{ height: '100%', background: 'var(--cyan)', borderRadius: 2 }}
              />
            </div>
          )}

          {steps.map(s => (
            <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ width: 20, height: 20, borderRadius: '50%', background: s.done ? 'rgba(16,185,129,0.15)' : 'rgba(var(--neutral-rgb),0.04)', border: `1px solid ${s.done ? 'rgba(16,185,129,0.40)' : 'rgba(var(--neutral-rgb),0.06)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {s.done
                  ? <CheckCircle size={12} color="var(--success)" />
                  : analysisStatus === 'running'
                    ? <Loader2 size={11} color="var(--cyan)" className="animate-spin" />
                    : <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--text-muted)' }} />}
              </div>
              <div>
                <p style={{ fontSize: 13, fontWeight: 500, color: s.done ? 'var(--text-primary)' : 'var(--text-muted)' }}>{s.name}</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{STEP_DESCRIPTIONS[s.name] ?? ''}</p>
              </div>
            </div>
          ))}
        </motion.div>

        {/* Actions */}
        <motion.div variants={fadeInUp} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            onClick={() => navigate(`/candidate/interview/${id}/feedback`)}
            disabled={!isComplete}
            className="btn-primary btn-primary-lg"
            style={{ width: '100%', justifyContent: 'center', opacity: isComplete ? 1 : 0.45, cursor: isComplete ? 'pointer' : 'not-allowed' }}
          >
            {isComplete
              ? <><Star size={18} /> View My Results</>
              : isFailed
                ? <>Results Unavailable</>
                : <><Loader2 size={18} className="animate-spin" /> Preparing Your Results…</>}
          </button>
          {!isComplete && <button onClick={() => navigate(`/candidate/interview/${id}/feedback`)} className="btn-ghost" style={{ width: '100%', justifyContent: 'center', height: 48 }}>
            View saved answers and session observations
          </button>}
          <button onClick={() => navigate('/candidate/dashboard')} className="btn-ghost" style={{ width: '100%', justifyContent: 'center', height: 48 }}>
            Go to Dashboard <ArrowRight size={16} />
          </button>
        </motion.div>
      </motion.div>
    </div>
  );
}
