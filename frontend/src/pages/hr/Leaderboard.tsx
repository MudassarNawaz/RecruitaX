// src/pages/hr/Leaderboard.tsx
//
// UC-16 (proposal §1.3.5): candidates for one job, ranked by the fused AI score.
// Every number here comes from the `scores` table — there is no mock fallback, so
// an empty table means the AI has genuinely not scored anyone yet.
import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Trophy, Star, Download, Eye, AlertTriangle, Loader2, Sparkles, XCircle,
} from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Badge } from '../../components/ui/Badge';
import { applicationStatusLabel, applicationStatusTone } from '../../utils/applicationStatus';
import { AIBadge } from '../../components/shared/AIBadge';
import { scoresApi } from '../../api/scores.api';
import type { LeaderboardEntry, PaginatedLeaderboard } from '../../api/scores.api';
import { reportsApi, saveBlob, reportErrorMessage } from '../../api/reports.api';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

const rankColors = ['var(--warning)', 'var(--text-secondary)', '#CD7F32'];
const rankIcons = ['🥇', '🥈', '🥉'];

const initials = (name: string): string =>
  name.split(' ').filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase() || '?';

/** A modality cell. `null` means the AI could not measure it — shown, not zeroed. */
const ModalityCell = ({ value, color }: { value: number | null; color: 'cyan' | 'violet' | 'blue' }) =>
  value === null
    ? <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Not measured</span>
    : <ProgressBar value={value} color={color} animated={false} showValue />;

export default function Leaderboard() {
  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);
  const { id: jobId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [board, setBoard] = useState<PaginatedLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState(30);

  const load = useCallback(async () => {
    if (!jobId) return;
    setLoading(true);
    try {
      const { data } = await scoresApi.getJobLeaderboard(jobId, { size: 100 });
      setBoard(data);
      setPct(Math.round(data.shortlist_pct));
      setError(null);
    } catch (err) {
      // Deliberately no fabricated rows: a failed request must never look like
      // a real ranking a recruiter could act on.
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(detail || 'Could not load the leaderboard.');
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => { void load(); }, [load]);

  const candidates: LeaderboardEntry[] = board?.items ?? [];
  const shortlistedCount = candidates.filter(c => c.is_shortlisted).length;

  const setShortlist = async (candidate: LeaderboardEntry, next: boolean) => {
    if (!jobId) return;
    setBusy(candidate.candidate_id);
    try {
      const { data } = await scoresApi.shortlist(candidate.candidate_id, {
        is_shortlisted: next,
        job_id: jobId,
      });
      toast.success(data.message);
      await load();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not update the shortlist.');
    } finally {
      setBusy(null);
    }
  };

  // Proposal §1.3.5 — flag the top N% automatically instead of one at a time.
  const handleAutoShortlist = async () => {
    if (!jobId) return;
    setBusy('auto');
    try {
      const { data } = await scoresApi.autoShortlist(jobId, { pct });
      setRecommendedIds(data.candidate_ids);
      toast.success(data.message);
      await load();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not load candidate suggestions.');
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    if (!jobId) return;
    setBusy('export');
    try {
      const { data: blob } = await reportsApi.exportCSV({ type: 'candidates', job_id: jobId });
      if (blob.size === 0) {
        toast.error('There is nothing to export yet.');
        return;
      }
      await saveBlob(blob, `recruitax_leaderboard_${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('Leaderboard exported.');
    } catch (err) {
      toast.error(await reportErrorMessage(err, 'Could not export the leaderboard.'));
    } finally {
      setBusy(null);
    }
  };

  const podium = candidates.length >= 3
    ? [candidates[1], candidates[0], candidates[2]]
    : [];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom: 24 }}>
        <button onClick={() => navigate('/hr/jobs')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer', padding: 0 }}>
          <ArrowLeft size={16} />Back to Jobs
        </button>
      </motion.div>

      <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Trophy size={22} color="var(--warning)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
              <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>Candidate Leaderboard</h2>
              <AIBadge label="AI Ranked" />
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {loading
                ? 'Loading…'
                : board
                  ? `${board.job.title} · ${board.total} candidate${board.total === 1 ? '' : 's'} scored · ${shortlistedCount} shortlisted`
                  : 'Ranked by the composite AI score'}
            </p>
          </div>
        </div>
        <button onClick={handleExport} className="btn-ghost" style={{ height: 40, fontSize: 13 }} disabled={busy !== null || candidates.length === 0}>
          {busy === 'export' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Export CSV
        </button>
      </motion.div>

      {/* Advisory suggestions — decisions remain explicit HR actions */}
      {!loading && !error && candidates.length > 0 && (
        <motion.div variants={fadeInUp} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20, borderLeft: '3px solid rgba(0,212,255,0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Sparkles size={18} color="var(--cyan)" />
            <div>
              <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Candidates to review</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Suggests the highest-ranked candidates. Review each application to shortlist, select or reject.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label htmlFor="pct" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Top</label>
            <input
              id="pct"
              type="number"
              min={1}
              max={100}
              value={pct}
              onChange={e => setPct(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
              style={{ width: 68, height: 38, padding: '0 10px', background: 'var(--deep)', border: '1px solid rgba(var(--neutral-rgb),0.08)', borderRadius: 10, color: 'var(--text-primary)', fontFamily: '"JetBrains Mono",monospace', fontSize: 13, textAlign: 'center' }}
            />
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>%</span>
            <button onClick={handleAutoShortlist} className="btn-primary" style={{ height: 38, fontSize: 13 }} disabled={busy !== null}>
              {busy === 'auto' ? <Loader2 size={14} className="animate-spin" /> : <Star size={14} />}Show suggestions
            </button>
          </div>
        </motion.div>
      )}

      {/* Top 3 podium */}
      {!loading && !error && podium.length === 3 && (
        <motion.div variants={fadeInUp} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 28 }}>
          {podium.map((c, pos) => {
            const rank = pos === 1 ? 1 : pos === 0 ? 2 : 3;
            const score = c.final_score;
            return (
              <motion.div key={c.candidate_id} whileHover={{ y: -4 }} className="card" style={{
                textAlign: 'center', padding: '24px 16px',
                borderTop: `3px solid ${rankColors[rank - 1]}`,
                boxShadow: rank === 1 ? `0 0 30px ${rankColors[0]}20` : 'none',
              }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>{rankIcons[rank - 1]}</div>
                <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'linear-gradient(135deg,var(--primary),var(--cyan))', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px', fontFamily: '"Sora",sans-serif', fontSize: 18, fontWeight: 700, color: '#fff' }}>
                  {initials(c.candidate_name)}
                </div>
                <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>{c.candidate_name}</p>
                <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 28, fontWeight: 600, color: score === null ? 'var(--text-muted)' : getScoreColor(score), lineHeight: 1, marginBottom: 8 }}>
                  {score === null ? '—' : score}
                </p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: c.confidence_label ? 8 : 0 }}>
                  {score === null ? 'Not scored' : getScoreLabel(score)}
                </p>
                {c.confidence_label && (
                  <Badge variant={c.confidence_label === 'Confident' ? 'success' : 'warning'}>{c.confidence_label}</Badge>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Full table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
          <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>All Candidates</h3>
        </div>

        {loading ? (
          <div style={{ padding: 24 }}><LoadingSkeleton variant="text" count={6} /></div>
        ) : error ? (
          <div style={{ padding: 24 }}>
            <EmptyState icon={AlertTriangle} title="Leaderboard unavailable" description={error} />
          </div>
        ) : candidates.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              icon={Trophy}
              title="No candidates scored yet"
              description="Candidates appear here once they finish their interview and the AI has analysed it."
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
              <thead><tr style={{ borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
                {['RANK', 'CANDIDATE', 'SCORE', 'CONTENT', 'CONFIDENCE', 'VOICE', 'STATUS', 'ACTION'].map(h => (
                  <th key={h} className="table-header-cell">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {candidates.map((c, i) => (
                  <tr key={c.candidate_id} className={`table-row${c.is_shortlisted ? ' shortlisted' : ''}`}>
                    <td className="table-cell" style={{ fontFamily: '"JetBrains Mono",monospace', fontWeight: 600, color: i < 3 ? rankColors[i] : 'var(--text-muted)', fontSize: 16 }}>#{c.rank}</td>
                    <td className="table-cell">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,var(--primary),var(--cyan))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Sora",sans-serif', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                          {initials(c.candidate_name)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <p style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 14 }}>{c.candidate_name}</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.candidate_email}</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Scored {formatDate(c.generated_at)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">
                      {c.final_score === null
                        ? <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
                        : <ScoreRing score={c.final_score} size={48} strokeWidth={5} />}
                    </td>
                    <td className="table-cell" style={{ width: 120 }}><ModalityCell value={c.nlp_score} color="cyan" /></td>
                    <td className="table-cell" style={{ width: 140 }}>
                      <ModalityCell value={c.emotion_score} color="violet" />
                      {c.confidence_label && (
                        <p style={{ fontSize: 10, color: c.confidence_label === 'Confident' ? 'var(--success)' : 'var(--warning)', marginTop: 4 }}>
                          {c.confidence_label}
                        </p>
                      )}
                    </td>
                    <td className="table-cell" style={{ width: 120 }}><ModalityCell value={c.voice_score} color="blue" /></td>
                    <td className="table-cell">
                      <Badge variant={applicationStatusTone(c.application_status)}>{applicationStatusLabel(c.application_status)}</Badge>
                      {recommendedIds.includes(c.candidate_id) && !['selected', 'rejected'].includes(c.application_status || '') && (
                        <p style={{ color: 'var(--cyan)', fontSize: 11, marginTop: 6 }}>Suggested for review</p>
                      )}
                    </td>
                    <td className="table-cell">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={() => navigate(`/hr/candidates/${c.candidate_id}`, {
                            state: { candidate: { candidate_id: c.candidate_id, job_id: jobId } },
                          })}
                          className="btn-icon"
                          title="Review"
                        >
                          <Eye size={14} />
                        </button>
                        {c.is_shortlisted ? (
                          <button
                            onClick={() => setShortlist(c, false)}
                            className="btn-icon"
                            title="Remove from shortlist"
                            disabled={busy !== null || ['selected', 'rejected'].includes(c.application_status || '')}
                          >
                            {busy === c.candidate_id ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                          </button>
                        ) : (
                          <button
                            onClick={() => setShortlist(c, true)}
                            className="btn-success"
                            style={{ height: 30, fontSize: 11, padding: '0 10px' }}
                            disabled={busy !== null || ['selected', 'rejected'].includes(c.application_status || '')}
                          >
                            {busy === c.candidate_id ? <Loader2 size={11} className="animate-spin" /> : <Star size={11} />}Shortlist
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
