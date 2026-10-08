// src/pages/hr/CandidateReview.tsx
import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Mail, Phone, Download, Star, XCircle, Brain, Eye,
  Loader2, AlertTriangle, RefreshCw, FileText, Video, VideoOff, Award,
} from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ScoreBreakdownCard } from '../../components/ui/ScoreBreakdownCard';
import { RecordingDiagnostics } from '../../components/ui/RecordingDiagnostics';
import { SessionEvents } from '../../components/ui/SessionEvents';
import { useSessionEvents } from '../../hooks/useSessionEvents';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { ConfidenceDonut } from '../../components/charts/ConfidenceDonut';
import { hrApi } from '../../api/hr.api';
import type { CandidateReviewDetail } from '../../api/hr.api';
import { interviewsApi } from '../../api/interviews.api';
import { reportsApi, saveBlob, reportErrorMessage } from '../../api/reports.api';
import { usePrivateMedia } from '../../hooks/usePrivateMedia';
import type { QuestionAnalysis } from '../../types';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';
import { formatDate } from '../../utils/formatters';
import { applicationStatusLabel, applicationStatusTone } from '../../utils/applicationStatus';
import { isAnalysisPending } from '../../utils/analysisStatus';
import toast from 'react-hot-toast';

const POLL_INTERVAL_MS = 8000;

interface CandidateLocationState {
  candidate?: { candidate_id: string; job_id?: string };
}

const barColor = (score: number): 'cyan' | 'amber' | 'red' =>
  score >= 70 ? 'cyan' : score >= 50 ? 'amber' : 'red';

/** '—' rather than a zero, so an unmeasured signal is never mistaken for a bad one. */
const metric = (value: number | null | undefined, suffix = ''): string =>
  value === null || value === undefined ? '—' : `${value}${suffix}`;

export default function CandidateReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const fromList = (location.state as CandidateLocationState | null)?.candidate;
  const candidateId = id ?? fromList?.candidate_id;
  const jobId = new URLSearchParams(location.search).get('job_id') || fromList?.job_id;

  const [data, setData] = useState<CandidateReviewDetail | null>(null);
  const sessionEvents = useSessionEvents(data?.interview_id, data?.interview_status);
  const [answers, setAnswers] = useState<QuestionAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<string | null>(null);
  const mediaUrl = usePrivateMedia([data?.profile_photo_url, data?.resume_url, ...answers.map(answer => answer.videoUrl)]);

  const load = useCallback(async (silent = false) => {
    if (!candidateId) {
      setError('No candidate was selected.');
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const { data: detail } = await hrApi.getCandidateDetail(candidateId, {
        job_id: jobId,
      });
      setData(detail);
      setError(null);

      // Per-answer video, transcript and scores live on the interview, not the
      // candidate, so this is a second call — and it is skipped when the candidate
      // has not sat the interview yet.
      if (detail.interview_id) {
        try {
          const { data: rows } = await interviewsApi.getResponses(detail.interview_id);
          setAnswers(rows);
        } catch {
          setAnswers([]);
        }
      } else {
        setAnswers([]);
      }
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(
        status === 404
          ? 'This candidate has not applied to any of your jobs.'
          : detail || 'Could not load this candidate.',
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [candidateId, jobId]);

  useEffect(() => { void load(); }, [load]);

  const analysisPending = data !== null && isAnalysisPending(data.analysis_status, data.score !== null);

  // Keep refreshing only while the AI is still working on this interview.
  useEffect(() => {
    if (!analysisPending) return;
    const timer = setInterval(() => { void load(true); }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [analysisPending, load]);

  const decide = async (kind: 'invite' | 'shortlist' | 'select' | 'reject') => {
    if (!data) return;
    setAction(kind);
    try {
      const request = kind === 'invite'
        ? hrApi.inviteInterview(data.candidate_id, { job_id: data.job_id })
        : kind === 'shortlist'
          ? hrApi.setShortlist(data.candidate_id, { is_shortlisted: true, job_id: data.job_id })
          : hrApi.decide(data.candidate_id, { job_id: data.job_id, status: kind === 'select' ? 'selected' : 'rejected' });
      const { data: result } = await request;
      toast.success(result.message);
      await load(true);
    } catch (err) {
      // No optimistic success here — the old version reported "shortlisted!" even
      // when the request failed, so a recruiter could not tell the two apart.
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || `Could not ${kind} this candidate.`);
    } finally {
      setAction(null);
    }
  };

  const handleReanalyze = async () => {
    if (!data?.interview_id || analysisPending || action === 'reanalyze') return;
    setAction('reanalyze');
    try {
      await interviewsApi.reanalyze(data.interview_id);
      toast.success('Re-analysis queued. Results refresh automatically.');
      await load(true);
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not queue re-analysis.');
    } finally {
      setAction(null);
    }
  };

  const handleReport = async () => {
    if (!data?.interview_id) {
      toast.error('There is no completed interview to export yet.');
      return;
    }
    setAction('report');
    try {
      const { data: blob } = await reportsApi.interviewPDF(data.interview_id);
      await saveBlob(blob, `${(data.name || 'candidate').replace(/\s+/g, '_')}_interview_report.pdf`);
      toast.success('Report download started.');
    } catch (err) {
      toast.error(await reportErrorMessage(err));
    } finally {
      setAction(null);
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
      <div>
        <button onClick={() => navigate(-1)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer', padding: 0, marginBottom: 24 }}>
          <ArrowLeft size={16} />Back
        </button>
        <EmptyState icon={AlertTriangle} title="Candidate unavailable" description={error ?? 'Nothing to show.'} />
      </div>
    );
  }

  const score = data.score;
  const status = data.application_status;
  const finalScore = score?.final_score ?? 0;
  const initials = data.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const modalities = score?.explainability?.modalities ?? [];
  const unmeasured = modalities.filter(m => !m.available).map(m => m.modality);

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom: 24 }}>
        <button onClick={() => navigate(-1)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer', padding: 0 }}>
          <ArrowLeft size={16} />Back
        </button>
      </motion.div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
        {/* Main column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          {/* Candidate header */}
          <motion.div variants={fadeInUp} className="card">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'linear-gradient(135deg,var(--primary),var(--cyan))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: '#fff', flexShrink: 0, overflow: 'hidden' }}>
                  {data.profile_photo_url
                    ? <img src={mediaUrl(data.profile_photo_url) || undefined} alt={`${data.name} profile`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : initials}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                    <h1 style={{ fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }}>{data.name}</h1>
                    <Badge variant={applicationStatusTone(status)}>
                      {applicationStatusLabel(status)}
                    </Badge>
                    {score?.rank !== null && score?.rank !== undefined && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: '"JetBrains Mono",monospace', fontSize: 12, fontWeight: 600, color: 'var(--cyan)' }}>
                        <Award size={13} />Rank #{score.rank}
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Applied for: {data.job_title} · {data.company}
                  </p>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--text-muted)' }}><Mail size={13} />{data.email}</span>
                    {data.phone && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--text-muted)' }}><Phone size={13} />{data.phone}</span>
                    )}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {data.interview_id && data.interview_status === 'completed' && (
                  <button onClick={handleReport} className="btn-ghost" style={{ height: 38, fontSize: 13 }} disabled={!!action}>
                    {action === 'report' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}Report
                  </button>
                )}
                {status !== 'rejected' && (
                  <button onClick={() => decide('reject')} className="btn-danger" style={{ height: 38, fontSize: 13 }} disabled={!!action}>
                    {action === 'reject' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}Reject candidate
                  </button>
                )}
                {data.ai_enabled && !data.interview_id && !['rejected', 'selected'].includes(status) && (
                  <button onClick={() => decide('invite')} className="btn-success" style={{ height: 38, fontSize: 13 }} disabled={!!action}>
                    {action === 'invite' ? <Loader2 size={14} className="animate-spin" /> : <Star size={14} />}
                    Shortlist for Interview
                  </button>
                )}
                {(data.interview_status === 'completed' || !data.ai_enabled) && status !== 'selected' && (
                  <button onClick={() => decide('select')} className="btn-success" style={{ height: 38, fontSize: 13 }} disabled={!!action}>
                    {action === 'select' ? <Loader2 size={14} className="animate-spin" /> : <Award size={14} />}Select candidate
                  </button>
                )}
                {score && !['shortlisted', 'selected', 'rejected'].includes(status) && (
                  <button onClick={() => decide('shortlist')} className="btn-success" style={{ height: 38, fontSize: 13 }} disabled={!!action || !score}>
                    {action === 'shortlist' ? <Loader2 size={14} className="animate-spin" /> : <Star size={14} />}
                    Shortlist for further review
                  </button>
                )}
              </div>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 16 }}>
              {data.reviewed_at ? `HR decision recorded ${formatDate(data.reviewed_at)}.` : 'Final selection or rejection is decided by HR after reviewing the application and interview.'}
            </p>
            {data.decision_reason && <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>{data.decision_reason}</p>}
          </motion.div>

          {/* Analysis state — shown instead of scores until the AI has finished */}
          {data.interview_id && <SessionEvents {...sessionEvents}/>}
          {score && (analysisPending || data.analysis_status === 'failed') && (
            <motion.div variants={fadeInUp} className="card" role="status">
              <h3 style={{ color: 'var(--text-primary)', fontSize: 16 }}>
                {analysisPending ? 'Re-analysis in progress — previous result shown below' : 'Re-analysis failed — previous result retained'}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 8 }}>
                {analysisPending ? 'The saved recordings are being processed again. This page refreshes automatically when the new results are ready.'
                  : data.analysis_error || 'The latest attempt did not produce a replacement score. Check the AI service and retry.'}
              </p>
            </motion.div>
          )}
          {!score && (
            <motion.div variants={fadeInUp} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                {analysisPending
                  ? <Loader2 size={18} color="var(--cyan)" className="animate-spin" />
                  : <AlertTriangle size={18} color="var(--warning)" />}
                <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {analysisPending ? 'AI analysis in progress' : data.analysis_status === 'failed' ? 'AI analysis failed' : 'No interview results yet'}
                </h3>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                {analysisPending
                  ? 'The recorded answers are being transcribed and scored. This page refreshes on its own.'
                  : data.analysis_error
                    ? data.analysis_error
                    : data.interview_id
                      ? 'This interview has not produced a score yet.'
                      : 'This candidate has not taken the interview yet.'}
              </p>
              {data.interview_id && !analysisPending && (
                <button onClick={handleReanalyze} className="btn-ghost" style={{ height: 36, fontSize: 13, marginTop: 14 }} disabled={!!action}>
                  {action === 'reanalyze' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}Run analysis again
                </button>
              )}
            </motion.div>
          )}

          {score && (
            <>
              <motion.div variants={fadeInUp}>
                <ScoreBreakdownCard
                  contentOnly={score.explainability?.scoringVersion === 'content-v2'}
                  finalScore={finalScore}
                  nlpScore={score.nlp_score ?? 0}
                  emotionScore={score.emotion_score ?? 0}
                  voiceScore={score.voice_score ?? 0}
                  nlpWeight={data.weights.nlp}
                  emotionWeight={data.weights.emotion}
                  voiceWeight={data.weights.voice}
                />
              </motion.div>

              {unmeasured.length > 0 && score.explainability?.scoringVersion !== 'content-v2' && (
                <motion.div variants={fadeInUp} className="card" style={{ borderColor: 'rgba(245,158,11,0.25)', background: 'rgba(245,158,11,0.05)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <AlertTriangle size={16} color="var(--warning)" />
                    <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                      Some signals could not be measured
                    </p>
                  </div>
                  {modalities.filter(m => !m.available).map(m => (
                    <p key={m.modality} style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                      <span style={{ color: 'var(--warning)', fontWeight: 600 }}>{m.label}:</span> Signal not measurable
                    </p>
                  ))}
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                    The remaining signals carry the full weight — the candidate is not scored zero for a missing one.
                  </p>
                </motion.div>
              )}

              {/* AI summary written over the real transcripts */}
              {score.ai_summary && (
                <motion.div variants={fadeInUp} className="ai-insight">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                    <Brain size={18} color="var(--cyan)" />
                    <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>AI Performance Summary</h3>
                    <AIBadge label="AI Analysis" />
                    <span style={{ marginLeft: 'auto', fontFamily: '"JetBrains Mono",monospace', fontSize: 20, fontWeight: 600, color: getScoreColor(finalScore) }}>
                      {finalScore} — {getScoreLabel(finalScore)}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8 }}>{score.ai_summary}</p>
                </motion.div>
              )}

            </>
          )}
              {/* Evidence remains reviewable even when no numeric score exists. */}
              <motion.div variants={fadeInUp} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Eye size={16} color="var(--violet)" />
                  <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Question Responses</h3>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>{answers.length} recorded</span>
                </div>

                {answers.length === 0 && (
                  <div style={{ padding: 24 }}>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No recorded answers are available for this interview.</p>
                  </div>
                )}

                {answers.map(answer => {
                  const src = mediaUrl(answer.videoUrl);
                  return (
                    <div key={answer.questionId} style={{ padding: '20px 24px', borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                          <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'rgba(37,99,235,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--interactive)', flexShrink: 0 }}>
                            Q{answer.position}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <p style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500, lineHeight: 1.5 }}>{answer.question}</p>
                            <div style={{ display: 'flex', gap: 10, marginTop: 5, flexWrap: 'wrap' }}>
                              {answer.category && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{answer.category}</span>}
                              {answer.durationSecs !== null && (
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{Math.round(answer.durationSecs)}s answer</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 18, fontWeight: 600, color: getScoreColor(answer.score), flexShrink: 0 }}>
                          {answer.analysisStatus === 'completed' ? answer.score : 'Not scored'}
                        </span>
                      </div>

                      {answer.analysisStatus === 'completed' && <div style={{ marginLeft: 34, marginBottom: 14 }}>
                        <ProgressBar value={answer.score} color={barColor(answer.score)} animated={false} />
                      </div>}

                      {/* Video and transcript side by side — the proposal's
                          "review interviews with transcripts" requirement. */}
                      <div style={{ marginLeft: 34, display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, alignItems: 'start' }}>
                        {src ? (
                          <video
                            src={src}
                            controls
                            preload="metadata"
                            style={{ width: '100%', borderRadius: 12, background: 'var(--void)', border: '1px solid rgba(var(--neutral-rgb),0.06)', display: 'block' }}
                          />
                        ) : (
                          <div style={{ width: '100%', aspectRatio: '4 / 3', borderRadius: 12, background: 'var(--deep)', border: '1px solid rgba(var(--neutral-rgb),0.06)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                            <VideoOff size={20} color="var(--text-muted)" />
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>No recording</span>
                          </div>
                        )}

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                            <FileText size={13} color="var(--cyan)" />
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500, letterSpacing: 0.4 }}>TRANSCRIPT</span>
                            {src && <Video size={12} color="var(--text-muted)" />}
                          </div>
                          <div style={{ background: 'var(--deep)', border: '1px solid rgba(var(--neutral-rgb),0.05)', borderRadius: 12, padding: 14, marginBottom: 12 }}>
                            <p style={{ fontSize: 13, color: answer.transcript ? 'var(--text-secondary)' : 'var(--text-muted)', lineHeight: 1.8, fontStyle: answer.transcript ? 'normal' : 'italic' }}>
                              {answer.transcript || (answer.analysisStatus === 'failed'
                                ? (answer.analysisError || 'This answer could not be transcribed.')
                                : 'Not transcribed yet.')}
                            </p>
                          </div>

                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {[
                              { label: answer.analysisStatus === 'completed' ? `Content ${answer.nlpScore}` : 'Human review needed', color: 'var(--cyan)' },
                              ...(answer.wpm !== null ? [{ label: `${Math.round(answer.wpm)} wpm`, color: 'var(--text-secondary)' }] : []),
                            ].map(chip => (
                              <span key={chip.label} style={{ padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 500, color: chip.color, background: 'rgba(var(--neutral-rgb),0.03)', border: '1px solid rgba(var(--neutral-rgb),0.06)' }}>
                                {chip.label}
                              </span>
                            ))}
                          </div>
                          {answer.analysisError && <p style={{ color: 'var(--warning)', fontSize: 12 }}>{answer.analysisError}</p>}
                          {answer.referenceWarning && <p style={{ color: 'var(--warning)', fontSize: 12 }}>{answer.referenceWarning}</p>}
                          {answer.modelAnswer && <details style={{ marginTop: 12 }}><summary>Private example answer — compare with recording</summary><p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>{answer.modelAnswer}</p></details>}
                          <RecordingDiagnostics data={answer.diagnostics}/>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </motion.div>
        </div>

        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {score && score.explainability?.scoringVersion !== 'content-v2' && (
            <motion.div variants={fadeInUp} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <Brain size={16} color="var(--violet)" />
                <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>Confidence</p>
              </div>
              <ConfidenceDonut
                confidentPct={score.confident_pct ?? 0}
                notConfidentPct={score.not_confident_pct ?? 0}
                label={score.confidence_label}
                score={score.confidence_score}
                available={score.confidence_label !== null}
                size={168}
              />
              <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 8, lineHeight: 1.6 }}>
                Two classes only — Confident or Not Confident.
              </p>
            </motion.div>
          )}

          {score && (
            <motion.div variants={fadeInUp} className="card">
              <p style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500, marginBottom: 14 }}>MEASUREMENTS — NOT ADDED TO SCORE</p>
              {[
                { label: 'Clarity', value: score.clarity_score, color: 'var(--violet)', bar: 'violet' as const },
                { label: 'Fluency', value: score.fluency_score, color: 'var(--cyan)', bar: 'cyan' as const },
                { label: 'Grammar', value: score.grammar_score, color: 'var(--interactive)', bar: 'blue' as const },
                { label: 'Completeness', value: score.completeness_score, color: 'var(--success)', bar: 'green' as const },
                { label: 'Relevance', value: score.similarity_score, color: 'var(--cyan)', bar: 'cyan' as const },
              ].map(m => (
                <div key={m.label} style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{m.label}</span>
                    <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: m.value === null ? 'var(--text-muted)' : m.color }}>
                      {m.value === null ? 'Not measured' : `${m.value}%`}
                    </span>
                  </div>
                  <ProgressBar value={m.value ?? 0} color={m.bar} animated={false} />
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid rgba(var(--neutral-rgb),0.05)' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Speaking rate</span>
                <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: score.wpm === null ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                  {metric(score.wpm, ' wpm')}
                </span>
              </div>
            </motion.div>
          )}

          {data.skills_profile.length > 0 && (
            <motion.div variants={fadeInUp} className="card">
              <p style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500, marginBottom: 12 }}>SKILLS</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {data.skills_profile.map(skill => (
                  <span key={skill} style={{ padding: '5px 12px', background: 'rgba(37,99,235,0.10)', border: '1px solid rgba(37,99,235,0.20)', borderRadius: 20, fontSize: 11, color: 'var(--nav-active)' }}>
                    {skill}
                  </span>
                ))}
              </div>
            </motion.div>
          )}

          <motion.div variants={fadeInUp} className="card">
            <p style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500, marginBottom: 12 }}>APPLICATION INFO</p>
            {[
              { label: 'Applied', value: data.applied_at ? formatDate(data.applied_at) : '—' },
              { label: 'Interview', value: data.completed_at ? formatDate(data.completed_at) : 'Not taken' },
              { label: 'Experience', value: data.years_of_experience ? `${data.years_of_experience} yrs` : '—' },
              { label: 'Analysis', value: String(data.analysis_status) },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 10, fontSize: 13 }}>
                <span style={{ color: 'var(--text-muted)' }}>{item.label}</span>
                <span style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>{item.value}</span>
              </div>
            ))}
            {data.resume_url && (
              <a href={mediaUrl(data.resume_url) ?? '#'} target="_blank" rel="noreferrer" className="btn-ghost" style={{ height: 36, fontSize: 13, width: '100%', marginTop: 6, textDecoration: 'none' }}>
                <FileText size={14} />View resume
              </a>
            )}
          </motion.div>

          {score && data.interview_id && (
            <motion.div variants={fadeInUp} className="card">
              <p style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500, marginBottom: 10 }}>ACTIONS</p>
              <button onClick={handleReanalyze} className="btn-ghost" style={{ height: 36, fontSize: 13, width: '100%' }} disabled={!!action || analysisPending}>
                {action === 'reanalyze' || analysisPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{analysisPending ? 'Re-analysis in progress' : 'Re-run AI analysis'}
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
