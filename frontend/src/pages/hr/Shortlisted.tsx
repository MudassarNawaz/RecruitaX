// src/pages/hr/Shortlisted.tsx
import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Star, Eye, Download, Mail, AlertTriangle, Loader2, XCircle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { hrApi } from '../../api/hr.api';
import type { ShortlistedItem } from '../../api/hr.api';
import { jobsApi } from '../../api/jobs.api';
import type { HRJobRow } from '../../api/jobs.api';
import { reportsApi, saveBlob, reportErrorMessage } from '../../api/reports.api';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

const selectStyle = {
  height: 40,
  padding: '0 12px',
  background: 'var(--surface)',
  border: '1px solid rgba(var(--neutral-rgb),0.08)',
  borderRadius: 10,
  color: 'var(--text-primary)',
  fontSize: 13,
  minWidth: 190,
};

const modalityColor: Record<string, string> = {
  NLP: 'var(--cyan)',
  Emotion: 'var(--violet)',
  Voice: 'var(--interactive)',
};

export default function Shortlisted() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<ShortlistedItem[]>([]);
  const [jobs, setJobs] = useState<HRJobRow[]>([]);
  const [jobId, setJobId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    jobsApi.hrList({ pageSize: 100 })
      .then(({ data }) => setJobs(data.data))
      .catch(() => setJobs([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await hrApi.getShortlisted({ job_id: jobId || undefined, size: 100 });
      setCandidates(data.items);
      setError(null);
    } catch (err) {
      // No mock fallback — an empty list and a visible error, so a failed request
      // is never mistaken for "these are your shortlisted candidates".
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(detail || 'Could not load the shortlist.');
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => { void load(); }, [load]);

  const handleExport = async () => {
    setBusy('export');
    try {
      const { data: blob } = await reportsApi.exportCSV({
        type: 'shortlisted',
        job_id: jobId || undefined,
      });
      if (blob.size === 0) {
        toast.error('There is nothing to export yet.');
        return;
      }
      await saveBlob(blob, `recruitax_shortlist_${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('Shortlist exported.');
    } catch (err) {
      toast.error(await reportErrorMessage(err, 'Could not export the shortlist.'));
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async (candidate: ShortlistedItem) => {
    setBusy(candidate.candidate_id);
    try {
      const { data } = await hrApi.setShortlist(candidate.candidate_id, {
        is_shortlisted: false,
        job_id: candidate.job_id,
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

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Shortlisted Candidates</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            {loading ? 'Loading…' : `${candidates.length} candidate${candidates.length === 1 ? '' : 's'} shortlisted`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <select value={jobId} onChange={e => setJobId(e.target.value)} style={selectStyle}>
            <option value="">All jobs</option>
            {jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}
          </select>
          <button onClick={handleExport} className="btn-ghost" style={{ height: 40, fontSize: 13 }} disabled={busy !== null || candidates.length === 0}>
            {busy === 'export' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Export List
          </button>
        </div>
      </motion.div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1, 2, 3].map(i => <LoadingSkeleton key={i} variant="card" height={100} />)}
        </div>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Shortlist unavailable" description={error} />
      ) : candidates.length === 0 ? (
        <EmptyState icon={Star} title="No shortlisted candidates" description="Shortlist candidates from the leaderboard to see them here." />
      ) : (
        <motion.div variants={staggerContainer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {candidates.map(candidate => (
            <motion.div key={`${candidate.candidate_id}-${candidate.job_id}`} variants={fadeInUp} className="card" style={{ display: 'flex', alignItems: 'center', gap: 20, borderLeft: '3px solid var(--success)' }}>
              <ScoreRing score={candidate.final_score ?? 0} size={70} strokeWidth={6} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                  <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>{candidate.name}</p>
                  <Badge variant="success">Shortlisted</Badge>
                  {candidate.rank !== null && (
                    <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12, fontWeight: 600, color: 'var(--cyan)' }}>#{candidate.rank}</span>
                  )}
                  {candidate.confidence_label && (
                    <Badge variant={candidate.confidence_label === 'Confident' ? 'success' : 'warning'}>
                      {candidate.confidence_label}
                    </Badge>
                  )}
                  <AIBadge label="AI Scored" />
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  {candidate.job_title} · {candidate.email}
                </p>
                <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                  {([
                    ['NLP', candidate.nlp_score],
                    ['Emotion', candidate.emotion_score],
                    ['Voice', candidate.voice_score],
                  ] as const).map(([label, value]) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}:</span>
                      <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: value === null ? 'var(--text-muted)' : modalityColor[label] }}>
                        {value === null ? '—' : value}
                      </span>
                    </div>
                  ))}
                  {candidate.applied_at && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Applied {formatDate(candidate.applied_at)}</span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <a href={`mailto:${candidate.email}`} className="btn-icon" title={`Email ${candidate.name}`}>
                  <Mail size={15} />
                </a>
                <button
                  onClick={() => handleRemove(candidate)}
                  className="btn-icon"
                  title="Remove from shortlist"
                  disabled={busy !== null}
                >
                  {busy === candidate.candidate_id ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
                </button>
                <button
                  onClick={() => navigate(`/hr/candidates/${candidate.candidate_id}`, {
                    state: { candidate: { candidate_id: candidate.candidate_id, job_id: candidate.job_id } },
                  })}
                  className="btn-ghost"
                  style={{ height: 36, fontSize: 12, padding: '0 12px' }}
                >
                  <Eye size={13} />Review
                </button>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
