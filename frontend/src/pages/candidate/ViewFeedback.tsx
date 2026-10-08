// src/pages/candidate/ViewFeedback.tsx
//
// The candidate's own AI feedback for one interview, read from
// GET /api/interviews/:id/feedback. Every number here is measured — there is no
// mock data and no client-side score arithmetic.
//
// Recording measurements are shown separately and never alter the content score.
import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Download, Brain, Mic, Eye, MessageSquare, TrendingUp,
  Loader2, AlertTriangle, Clock, FileText, Info,
} from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { ScoreBreakdownCard } from '../../components/ui/ScoreBreakdownCard';
import { RecordingDiagnostics } from '../../components/ui/RecordingDiagnostics';
import { SessionEvents } from '../../components/ui/SessionEvents';
import { useSessionEvents } from '../../hooks/useSessionEvents';
import { EmptyState } from '../../components/ui/EmptyState';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { ConfidenceDonut } from '../../components/charts/ConfidenceDonut';
import { ScoreRadarChart } from '../../components/charts/ScoreRadarChart';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';
import { interviewsApi } from '../../api/interviews.api';
import { reportsApi, saveBlob, reportErrorMessage } from '../../api/reports.api';
import { applicationStatusLabel, applicationStatusTone } from '../../utils/applicationStatus';
import { isAnalysisPending } from '../../utils/analysisStatus';
import { Badge } from '../../components/ui/Badge';
import type { InterviewFeedback, QuestionAnalysis } from '../../types';
import toast from 'react-hot-toast';

/** Analysis takes ~30-90s per answer on CPU, so poll while it is still running. */
const POLL_INTERVAL_MS = 6000;

const barColor = (score: number) => (score >= 70 ? 'cyan' : score >= 50 ? 'amber' : 'red');

const confidenceColor = (label: string | null) =>
  label === 'Confident' ? 'var(--success)' : label ? 'var(--warning)' : 'var(--text-muted)';

const fmtDuration = (secs: number | null) => {
  if (secs === null || !Number.isFinite(secs)) return null;
  const total = Math.round(secs);
  return total >= 60 ? `${Math.floor(total / 60)}m ${total % 60}s` : `${total}s`;
};

export default function ViewFeedback() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const sessionEvents = useSessionEvents(id);
  const [data, setData] = useState<InterviewFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    try {
      const { data: payload } = await interviewsApi.getFeedback(id);
      setData(payload);
      setError(null);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response?.status;
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(
        status === 404 ? 'This interview could not be found.'
          : status === 403 ? 'You do not have access to this interview.'
          : detail || 'Could not load your feedback. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  // Keep refreshing while the AI is still working, then stop.
  const stillProcessing = data !== null && isAnalysisPending(data.analysisStatus, data.scored);

  useEffect(() => {
    if (!stillProcessing) return;
    const timer = setInterval(() => { void load(true); }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [stillProcessing, load]);

  const handleExport = async () => {
    if (!id) return;
    setExporting(true);
    try {
      const { data: blob } = await reportsApi.interviewPDF(id);
      const name = (data?.jobTitle || 'interview').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
      await saveBlob(blob, `recruitax_${name}_feedback.pdf`);
      toast.success('Report download started');
    } catch (err: unknown) {
      toast.error(await reportErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <LoadingSkeleton variant="card" height={200} />
        <LoadingSkeleton variant="card" height={300} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Feedback unavailable"
        description={error ?? 'No feedback for this interview.'}
        action={
          <button className="btn-primary" onClick={() => navigate('/candidate/interviews')}>
            Back to Interviews
          </button>
        }
      />
    );
  }

  const backButton = (
    <motion.div variants={fadeInUp} style={{ marginBottom: 24 }}>
      <button
        onClick={() => navigate('/candidate/interviews')}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer', padding: 0 }}
      >
        <ArrowLeft size={16} /> Back to Interviews
      </button>
    </motion.div>
  );

  // ── Not scored yet: show honest progress or a failure, never a fabricated 0 ──
  if (!data.scored) {
    const failed = data.analysisStatus === 'failed';
    return (
      <motion.div variants={staggerContainer} initial="hidden" animate="show">
        {backButton}
        <SessionEvents {...sessionEvents}/>
        <motion.div variants={fadeInUp} className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14, margin: '0 auto 18px',
            background: failed ? 'rgba(239,68,68,0.12)' : 'rgba(0,212,255,0.10)',
            border: `1px solid ${failed ? 'rgba(239,68,68,0.25)' : 'rgba(0,212,255,0.20)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {failed
              ? <AlertTriangle size={24} color="var(--danger)" />
              : <Loader2 size={24} color="var(--cyan)" className="animate-spin" />}
          </div>
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 19, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
            {failed ? 'Analysis could not be completed' : 'Your interview is still being analysed'}
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, maxWidth: 460, margin: '0 auto' }}>
            {failed
              ? (data.analysisError || 'The AI analysis failed. Your recruiter can re-run it from their dashboard.')
              : 'The AI is transcribing your answers and comparing their content with the reference answers. This usually takes a few minutes — this page refreshes on its own.'}
          </p>
          {!failed && (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock size={13} /> Status: {data.analysisStatus}
            </p>
          )}
          {failed && (
            <div style={{ marginTop: 20 }}>
              <button className="btn-ghost" onClick={() => void load()} style={{ height: 38, fontSize: 13 }}>
                Check again
              </button>
            </div>
          )}
        </motion.div>
        {data.questionBreakdown.map(answer => <motion.div key={answer.questionId} variants={fadeInUp} className="card" style={{ marginTop: 16 }}>
          <h3>{answer.question}</h3>
          <p style={{ color: 'var(--text-secondary)', marginTop: 10 }}>{answer.transcript || 'Transcript not available yet.'}</p>
          {answer.analysisError && <p style={{ color: 'var(--warning)', marginTop: 10 }}>{answer.analysisError}</p>}
          <RecordingDiagnostics data={answer.diagnostics}/>
        </motion.div>)}
      </motion.div>
    );
  }

  // ── Scored ────────────────────────────────────────────────────────────────
  const modalities = data.explainability?.modalities ?? [];
  const contentOnly = data.explainability?.scoringVersion === 'content-v2';
  const unavailable = modalities.filter(m => !m.available).map(m => m.modality);
  const coverage = data.explainability?.coverage;

  const metrics: Array<{ label: string; value: number; unit: string; icon: typeof Mic; color: string; measured: boolean }> = [
    { label: 'Words/Min', value: Math.round(data.wpm), unit: ' WPM', icon: Mic, color: 'var(--interactive)', measured: data.wpm > 0 },
    { label: 'ASR Clarity', value: Math.round(data.clarity), unit: '%', icon: MessageSquare, color: 'var(--violet)', measured: data.clarity > 0 },
    { label: 'Pause/filler diagnostic', value: Math.round(data.fluency ?? 0), unit: '/100', icon: Mic, color: 'var(--cyan)', measured: data.fluency != null },
    { label: 'Answer Coverage', value: Math.round(data.completeness), unit: '%', icon: TrendingUp, color: 'var(--success)', measured: data.completeness > 0 },
  ];

  const detailMetrics = [
    { label: 'ASR clarity', value: data.clarity, measured: data.clarity > 0, hint: 'How confidently speech-to-text decoded the recording; not part of your score' },
    { label: 'Pause/filler diagnostic', value: data.fluency ?? 0, measured: data.fluency != null, hint: 'Experimental pause/filler heuristic, not a validated ability measure or part of your score' },
    { label: 'Grammar diagnostic', value: data.grammar, measured: data.grammar > 0, hint: 'Language-model diagnostic shown for review; not part of your score' },
    { label: 'Answer coverage', value: data.completeness, measured: data.completeness > 0, hint: 'Response-length coverage diagnostic; not part of your score' },
    { label: 'Relevance', value: data.similarity, measured: true, hint: 'How closely your answers matched what was asked' },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {backButton}

      {/* Header */}
      <motion.div variants={fadeInUp} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <CompanyLogo name={data.company} size={48} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
              <h1 style={{ fontFamily: '"Sora",sans-serif', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>{data.jobTitle}</h1>
              <AIBadge label="AI Scored" />
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {data.company}
              {data.completedAt && ` · ${new Date(data.completedAt).toLocaleDateString()}`}
              {data.rank !== null && ` · Rank #${data.rank}`}
            </p>
          </div>
        </div>
        <button className="btn-ghost" style={{ height: 38, fontSize: 13 }} onClick={handleExport} disabled={exporting}>
          <Download size={15} />{exporting ? 'Generating…' : 'Export PDF'}
        </button>
      </motion.div>

      {/* Score Breakdown */}
      {(stillProcessing || data.analysisStatus === 'failed') && <motion.div variants={fadeInUp} className="card" role="status" style={{ marginBottom: 20 }}>
        <p style={{ color: 'var(--text-secondary)' }}>{stillProcessing
          ? 'HR requested re-analysis. These are your previous results; this page refreshes automatically when the new results are ready.'
          : 'The latest re-analysis did not finish. Your previous result is retained; HR can check the AI service and retry.'}</p>
      </motion.div>}
      <SessionEvents {...sessionEvents}/>
      <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 20 }}>
        <Badge variant={applicationStatusTone(data.applicationStatus)}>{applicationStatusLabel(data.applicationStatus)}</Badge>
        <p style={{ color: 'var(--text-secondary)', marginTop: 10, fontSize: 13 }}>
          {data.applicationStatus === 'selected' ? 'HR has selected you for this role.'
            : data.applicationStatus === 'rejected' ? 'HR has decided not to take this application forward.'
            : 'Your interview is complete. HR will review your application and record the hiring decision.'}
        </p>
        {data.decisionReason && <p style={{ color: 'var(--text-primary)', marginTop: 8 }}>{data.decisionReason}</p>}
      </motion.div>
      <motion.div variants={fadeInUp} style={{ marginBottom: 20 }}>
        <ScoreBreakdownCard
          contentOnly={contentOnly}
          finalScore={data.finalScore}
          nlpScore={data.nlpScore}
          emotionScore={data.emotionScore}
          voiceScore={data.voiceScore}
          nlpWeight={data.nlpWeight}
          emotionWeight={data.emotionWeight}
          voiceWeight={data.voiceWeight}
        />
      </motion.div>

      {/* Modalities the AI could not measure — stated, not hidden behind a 0 */}
      {!contentOnly && unavailable.length > 0 && (
        <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-start', borderColor: 'rgba(245,158,11,0.22)' }}>
          <AlertTriangle size={16} color="var(--warning)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <p style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500, marginBottom: 4 }}>
              Some signals could not be measured
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              {modalities.filter(m => !m.available).map(m => m.label).join(' and ')} could not be analysed
              {unavailable.includes('emotion') && ' (usually because your face was not clearly visible)'}.
              Your final score was calculated from the remaining signals only, so this did not count against you.
            </p>
          </div>
        </motion.div>
      )}

      {/* Confidence + modality shape */}
      {!contentOnly && <>
      <motion.div variants={fadeInUp} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 20 }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>Confidence</h3>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· two-class</span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
            Every moment of your interview was classified as Confident or Not Confident.
          </p>
          <ConfidenceDonut
            confidentPct={data.confidentPct}
            notConfidentPct={data.notConfidentPct}
            label={data.confidenceLabel}
            score={data.confidence}
            available={!unavailable.includes('emotion') || data.confidentPct + data.notConfidentPct > 0}
          />
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--success)' }} />
              Confident {data.confidentPct.toFixed(0)}%
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--warning)' }} />
              Not Confident {data.notConfidentPct.toFixed(0)}%
            </span>
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            Performance shape
          </h3>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
            Answer content, facial confidence and vocal delivery, side by side.
          </p>
          <ScoreRadarChart
            nlpScore={data.nlpScore}
            emotionScore={data.emotionScore}
            voiceScore={data.voiceScore}
            unavailable={unavailable}
          />
        </div>
      </motion.div>

      {/* Headline metric cards */}
      </>}
      <motion.div variants={fadeInUp} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 20 }}>
        {metrics.map(m => (
          <div key={m.label} className="card" style={{ textAlign: 'center', padding: '20px 16px' }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: `${m.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <m.icon size={18} color={m.color} />
            </div>
            {m.measured ? (
              <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 28, fontWeight: 600, color: m.color, lineHeight: 1, marginBottom: 4 }}>
                {m.value}<span style={{ fontSize: 16, color: 'var(--text-muted)' }}>{m.unit}</span>
              </p>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 4, minHeight: 28 }}>
                Not measured
              </p>
            )}
            <p className="kpi-label" style={{ marginBottom: 0 }}>{m.label}</p>
          </div>
        ))}
      </motion.div>

      {/* Sub-metric detail */}
      <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16 }}>
          What the AI measured
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 }}>
          {detailMetrics.map(d => (
            <div key={d.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{d.label}</span>
                <span style={{
                  fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600,
                  color: d.measured ? getScoreColor(d.value) : 'var(--text-muted)',
                }}>
                  {d.measured ? Math.round(d.value) : '—'}
                </span>
              </div>
              <ProgressBar value={d.measured ? d.value : 0} color={d.measured ? barColor(d.value) : 'blue'} animated={false} />
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.5 }}>{d.hint}</p>
            </div>
          ))}
        </div>
      </motion.div>

      {/* AI Summary */}
      {data.aiSummary && (
        <motion.div variants={fadeInUp} style={{ marginBottom: 20 }}>
          <div className="ai-insight">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <Brain size={18} color="var(--cyan)" />
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
                AI Performance Summary
              </h3>
              <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 20, fontWeight: 600, color: getScoreColor(data.finalScore), marginLeft: 'auto' }}>
                {Math.round(data.finalScore)} — {getScoreLabel(data.finalScore)}
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8, whiteSpace: 'pre-line' }}>{data.aiSummary}</p>
          </div>
        </motion.div>
      )}

      {/* Per-question breakdown with the real transcript */}
      <motion.div variants={fadeInUp} className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Eye size={17} color="var(--violet)" />
          <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
            Question-by-Question Breakdown
          </h3>
          {coverage && coverage.failed > 0 && (
            <span style={{ fontSize: 11, color: 'var(--warning)', marginLeft: 'auto' }}>
              {coverage.analysed} of {coverage.expected} answers analysed
            </span>
          )}
        </div>

        {data.questionBreakdown.length === 0 ? (
          <div style={{ padding: '32px 24px' }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
              No recorded answers were found for this interview.
            </p>
          </div>
        ) : (
          data.questionBreakdown.map((q: QuestionAnalysis, i) => {
            const done = q.analysisStatus === 'completed';
            const duration = fmtDuration(q.durationSecs);
            return (
              <div key={q.responseId ?? q.questionId} style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'rgba(37,99,235,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--interactive)', flexShrink: 0 }}>
                      Q{i + 1}
                    </span>
                    <p style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500, lineHeight: 1.5 }}>{q.question}</p>
                  </div>
                  <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 18, fontWeight: 600, color: done ? getScoreColor(q.score) : 'var(--text-muted)', flexShrink: 0 }}>
                    {done ? Math.round(q.score) : '—'}
                  </span>
                </div>

                <div style={{ marginLeft: 34 }}>
                  <ProgressBar value={done ? q.score : 0} color={done ? barColor(q.score) : 'blue'} animated={false} />

                  <div style={{ display: 'flex', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
                    {!contentOnly && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Confidence:{' '}
                      <span style={{ color: confidenceColor(q.confidenceLabel), fontWeight: 500 }}>
                        {q.confidenceLabel ?? 'Not measured'}
                      </span>
                    </span>}
                    {done && (
                      <>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Content: <span style={{ color: 'var(--cyan)', fontFamily: '"JetBrains Mono",monospace', fontWeight: 600 }}>{Math.round(q.nlpScore)}</span>
                        </span>
                        {!contentOnly && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Delivery: <span style={{ color: 'var(--interactive)', fontFamily: '"JetBrains Mono",monospace', fontWeight: 600 }}>{Math.round(q.voiceScore)}</span>
                        </span>}
                      </>
                    )}
                    {q.wpm !== null && (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Pace: <span style={{ color: 'var(--text-secondary)', fontFamily: '"JetBrains Mono",monospace' }}>{Math.round(q.wpm)} wpm</span>
                      </span>
                    )}
                    {duration && (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Length: <span style={{ color: 'var(--text-secondary)', fontFamily: '"JetBrains Mono",monospace' }}>{duration}</span>
                      </span>
                    )}
                  </div>

                  {q.referenceWarning && <p role="alert" style={{ color: 'var(--warning)', marginTop: 12 }}>{q.referenceWarning}</p>}
                  <RecordingDiagnostics data={q.diagnostics}/>
                  {/* Real Whisper transcript */}
                  <div style={{ marginTop: 12, padding: '12px 14px', background: 'rgba(var(--neutral-rgb),0.02)', border: '1px solid rgba(var(--neutral-rgb),0.04)', borderRadius: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <FileText size={12} color="var(--text-muted)" />
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        Your answer, transcribed
                      </span>
                    </div>
                    <p style={{ fontSize: 13, color: q.transcript ? 'var(--text-secondary)' : 'var(--text-muted)', lineHeight: 1.7, fontStyle: q.transcript ? 'normal' : 'italic' }}>
                      {q.transcript
                        || (q.analysisError
                          ? `This answer could not be analysed: ${q.analysisError}`
                          : done
                            ? 'No speech was detected in this recording.'
                            : 'Not analysed yet.')}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* How the score was produced */}
        {data.explainability && (
          <div style={{ padding: '16px 24px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Info size={14} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7 }}>
              Final score = {data.explainability.formula}. New assessments compare answer content with private example answers. Recording diagnostics do not affect scores. Transcripts and references need human review; these scores are not validated measures of hiring suitability.
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
