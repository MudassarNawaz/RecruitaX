// src/pages/hr/Candidates.tsx
//
// The MOCK list this fell back to named two real people with scores of 92 and 88.
// On a failed request HR would have been reading, and possibly acting on, invented
// candidates — so a failure now says so.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Eye, AlertTriangle, Users } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { applicationStatusLabel, applicationStatusTone } from '../../utils/applicationStatus';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { hrApi } from '../../api/hr.api';
import type { ShortlistedItem } from '../../api/hr.api';
import { formatDate } from '../../utils/formatters';

export default function Candidates() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<ShortlistedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    // This is the CV review queue: applications appear before an interview or AI score exists.
    hrApi.getApplications({ size: 100 })
      .then(({ data }) => { setCandidates(data.items); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Could not load candidates.');
        setCandidates([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredCandidates = candidates.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.job_title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
        <div>
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            All Candidates
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Review and manage all candidates from your job postings</p>
        </div>
      </motion.div>

      <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 24, padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search by name, email, or position..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: 'var(--text-primary)',
              fontSize: 14,
              outline: 'none',
            }}
          />
        </div>
      </motion.div>

      <motion.div variants={fadeInUp}>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <LoadingSkeleton key={i} variant="card" height={100} />
            ))}
          </div>
        ) : error ? (
          <EmptyState icon={AlertTriangle} title="Candidates unavailable" description={error} />
        ) : candidates.length === 0 ? (
          <EmptyState icon={Users} title="No applications yet" description="Candidates will appear here after they apply with a CV." />
        ) : filteredCandidates.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No candidates found"
            description="Try adjusting your search filters"
          />
        ) : (
          <motion.div variants={staggerContainer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filteredCandidates.map((c) => (
              <motion.div
                key={`${c.candidate_id}:${c.job_id}`}
                variants={fadeInUp}
                className="card"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 20,
                  borderLeft: c.final_score && c.final_score >= 80 ? '3px solid var(--success)' : '3px solid rgba(var(--neutral-rgb),0.06)',
                }}
              >
                {c.final_score ? (
                  <ScoreRing score={c.final_score} size={70} strokeWidth={6} />
                ) : (
                  <div
                    style={{
                      width: 70,
                      height: 70,
                      borderRadius: '50%',
                      background: 'rgba(var(--neutral-rgb),0.04)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontFamily: '"Sora",sans-serif',
                      fontSize: 24,
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {c.name
                      .split(' ')
                      .map((n: string) => n[0])
                      .join('')}
                  </div>
                )}

                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <div>
                      <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                        {c.name}
                      </p>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        {c.email}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
                    <div>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>POSITION</p>
                      <p style={{ fontSize: 13, color: 'var(--text-primary)' }}>{c.job_title}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>APPLIED</p>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{c.applied_at ? formatDate(c.applied_at) : '—'}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>STATUS</p>
                      <Badge variant={applicationStatusTone(c.application_status)}>
                        {applicationStatusLabel(c.application_status)}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    onClick={() => navigate(`/hr/candidates/${c.candidate_id}`, { state: { candidate: c } })}
                    style={{
                      padding: '8px 12px',
                      background: 'rgba(37,99,235,0.15)',
                      border: '1px solid rgba(37,99,235,0.30)',
                      borderRadius: 6,
                      color: 'var(--nav-active)',
                      fontSize: 12,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      transition: 'all 200ms',
                    }}
                  >
                    <Eye size={14} />
                    View
                  </button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
}
