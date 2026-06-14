// src/pages/hr/Candidates.tsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Eye } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { hrApi } from '../../api/hr.api';
import type { CandidateListItem, PaginatedCandidates } from '../../api/hr.api';
import { formatDate } from '../../utils/formatters';

const MOCK: CandidateListItem[] = [
  { candidate_id: 'c1', name: 'Asad Asghar', email: 'ali@email.com', job_title: 'Senior React Developer', final_score: 92, interview_status: 'completed', application_status: 'applied', applied_at: new Date(Date.now() - 7 * 86400000).toISOString() },
  { candidate_id: 'c2', name: 'Mudassar Nawaz', email: 'sara@email.com', job_title: 'Full Stack Engineer', final_score: 88, interview_status: 'completed', application_status: 'applied', applied_at: new Date(Date.now() - 5 * 86400000).toISOString() },
].map(candidate => ({ ...candidate, is_shortlisted: false }));

export default function Candidates() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchCandidates();
  }, []);

  const fetchCandidates = async () => {
    setLoading(true);
    try {
      const response = await hrApi.getShortlisted();
      const payload = response.data as PaginatedCandidates | CandidateListItem[];
      setCandidates(Array.isArray(payload) ? payload : payload.items);
    } catch {
      setCandidates(MOCK);
    } finally {
      setLoading(false);
    }
  };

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
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: '#E8F0FF', marginBottom: 4 }}>
            All Candidates
          </h2>
          <p style={{ color: '#8BA3C7', fontSize: 14 }}>Review and manage all candidates from your job postings</p>
        </div>
      </motion.div>

      <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 24, padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Search size={16} color="#3D5A80" />
          <input
            type="text"
            placeholder="Search by name, email, or position..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: '#E8F0FF',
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
        ) : filteredCandidates.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No candidates found"
            description={searchTerm ? 'Try adjusting your search filters' : 'No candidates available yet'}
          />
        ) : (
          <motion.div variants={staggerContainer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filteredCandidates.map((c) => (
              <motion.div
                key={c.candidate_id}
                variants={fadeInUp}
                className="card"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 20,
                  borderLeft: c.final_score && c.final_score >= 80 ? '3px solid #10B981' : '3px solid rgba(255,255,255,0.06)',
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
                      background: 'rgba(255,255,255,0.04)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontFamily: '"Sora",sans-serif',
                      fontSize: 24,
                      fontWeight: 700,
                      color: '#3D5A80',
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
                      <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: '#E8F0FF', marginBottom: 2 }}>
                        {c.name}
                      </p>
                      <p style={{ fontSize: 12, color: '#8BA3C7', marginBottom: 4 }}>
                        {c.email}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
                    <div>
                      <p style={{ fontSize: 11, color: '#3D5A80', marginBottom: 2 }}>POSITION</p>
                      <p style={{ fontSize: 13, color: '#E8F0FF' }}>{c.job_title}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 11, color: '#3D5A80', marginBottom: 2 }}>APPLIED</p>
                      <p style={{ fontSize: 13, color: '#8BA3C7' }}>{formatDate(c.applied_at)}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 11, color: '#3D5A80', marginBottom: 2 }}>STATUS</p>
                      <Badge variant={c.interview_status === 'completed' ? 'success' : 'muted'}>
                        {c.interview_status === 'completed' ? 'Interviewed' : 'Applied'}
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
                      color: '#60A5FA',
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
