// src/pages/hr/ManageJobs.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Edit2, BarChart2, Trash2, ToggleLeft, ToggleRight, AlertTriangle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { Modal } from '../../components/ui/Modal';
import { jobsApi } from '../../api/jobs.api';
import type { HRJobRow } from '../../api/jobs.api';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

export default function ManageJobs() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<HRJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  useEffect(() => {
    // pageSize is generous because the search box filters client-side.
    jobsApi.hrList({ pageSize: 100 })
      .then(({ data }) => { setJobs(data.data); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        const detail = err.response?.data?.detail || 'Failed to load jobs.';
        setError(detail);
        toast.error(detail);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = jobs.filter(j => j.title.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await jobsApi.delete(deleteTarget);
      setJobs(j => j.filter(x => x.id !== deleteTarget));
      toast.success('Job deleted successfully');
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Failed to delete job');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleToggleStatus = async (job: HRJobRow) => {
    const next = job.status === 'active' ? 'draft' : 'active';
    try {
      await jobsApi.updateStatus(job.id, next);
      setJobs(prev => prev.map(j => j.id === job.id ? { ...j, status: next } : j));
      toast.success(`Job ${next === 'active' ? 'published' : 'set to draft'}`);
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Failed to update status');
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Manage Jobs</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{jobs.length} total jobs posted</p>
        </div>
        <button onClick={() => navigate('/hr/jobs/create')} className="btn-primary" style={{ height: 42 }}><Plus size={15} />Post New Job</button>
      </motion.div>

      {/* Search */}
      <motion.div variants={fadeInUp} style={{ position: 'relative', marginBottom: 20, maxWidth: 400 }}>
        <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search jobs..." className="input-dark" style={{ paddingLeft: 36 }} />
      </motion.div>

      {/* Table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? <div style={{ padding: 24 }}><LoadingSkeleton variant="text" count={5} /></div>
          : error ? <EmptyState icon={AlertTriangle} title="Jobs unavailable" description={error} />
            : jobs.length === 0 ? <EmptyState icon={Plus} title="No jobs yet" description="Post your first job to get started." />
              : filtered.length === 0 ? <EmptyState icon={Search} title="No jobs found" description="No job title matches your search." />
                : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr style={{ borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
                  {['JOB TITLE', 'STATUS', 'APPLICANTS', 'DEADLINE', 'CREATED', 'ACTIONS'].map(h => <th key={h} className="table-header-cell">{h}</th>)}
                </tr></thead>
                <tbody>
                  {filtered.map(j => (
                    <tr key={j.id} className="table-row">
                      <td className="table-cell">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <p style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 14 }}>{j.title}</p>
                          {j.aiEnabled && <AIBadge label="AI" />}
                        </div>
                      </td>
                      <td className="table-cell">
                        <Badge variant={j.status === 'active' ? 'success' : j.status === 'draft' ? 'warning' : 'muted'}>
                          {j.status.charAt(0).toUpperCase() + j.status.slice(1)}
                        </Badge>
                      </td>
                      <td className="table-cell">
                        <span style={{ fontFamily: '"JetBrains Mono",monospace', fontWeight: 600, color: 'var(--cyan)', fontSize: 16 }}>{j.applicants}</span>
                        {/* Applicants and scored applicants are different numbers; the
                            leaderboard is only meaningful once the AI has scored some. */}
                        {j.applicants > 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>{j.scoredCount} scored</span>
                        )}
                      </td>
                      <td className="table-cell" style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{j.deadline ? formatDate(j.deadline) : '—'}</td>
                      <td className="table-cell" style={{ color: 'var(--text-muted)', fontSize: 12 }}>{formatDate(j.createdAt)}</td>
                      <td className="table-cell">
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => handleToggleStatus(j)} className="btn-icon" title={j.status === 'active' ? 'Set to Draft' : 'Publish'}>
                            {j.status === 'active' ? <ToggleRight size={14} color="var(--success)" /> : <ToggleLeft size={14} color="var(--warning)" />}
                          </button>
                          <button onClick={() => navigate(`/hr/jobs/${j.id}/leaderboard`)} className="btn-icon" title="Leaderboard"><BarChart2 size={14} /></button>
                          <button onClick={() => navigate(`/hr/jobs/${j.id}/edit`)} className="btn-icon" title="Edit"><Edit2 size={14} /></button>
                          <button onClick={() => setDeleteTarget(j.id)} className="btn-icon" title="Delete" style={{ color: 'var(--danger)' }}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
        }
      </motion.div>

      {/* Delete Confirm Modal */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Job Posting">
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24, lineHeight: 1.7 }}>
          Are you sure you want to delete this job? All associated applications and data will be permanently removed. This action cannot be undone.
        </p>
        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={() => setDeleteTarget(null)} className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
          <button onClick={handleDelete} className="btn-danger" style={{ flex: 1, justifyContent: 'center' }}>Delete Job</button>
        </div>
      </Modal>
    </motion.div>
  );
}
