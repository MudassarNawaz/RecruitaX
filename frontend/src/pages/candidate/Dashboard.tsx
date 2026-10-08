// src/pages/candidate/Dashboard.tsx
//
// Every figure here comes from GET /api/candidates/dashboard. The page used to fall
// back to a fabricated set of applications, interviews and an "84" best score when
// that request failed, which made a broken session indistinguishable from a good one.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Video, FileText, TrendingUp, ArrowRight, Calendar, Clock, Zap, AlertTriangle } from 'lucide-react';
import { staggerContainer, fadeInUp, cardHover } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { StatusDot } from '../../components/shared/StatusDot';
import { useAuthStore } from '../../store/authStore';
import { candidateApi } from '../../api/candidate.api';
import type { DashboardStats } from '../../api/candidate.api';
import { formatDate, formatRelativeTime } from '../../utils/formatters';
import { getScoreColor } from '../../utils/scoreHelpers';

const statusConfig: Record<string, { label: string; variant: 'success'|'warning'|'danger'|'ai'|'muted'; dot: 'green'|'cyan'|'amber'|'red'|'muted' }> = {
  pending:             { label: 'Applied',     variant: 'muted',   dot: 'muted' },
  under_review:        { label: 'In Review',   variant: 'warning', dot: 'amber' },
  interview_scheduled: { label: 'Scheduled',   variant: 'ai',      dot: 'cyan'  },
  shortlisted:         { label: 'Shortlisted', variant: 'success', dot: 'green' },
  selected:            { label: 'Selected by HR', variant: 'success', dot: 'green' },
  rejected:            { label: 'Rejected',    variant: 'danger',  dot: 'red'   },
};

export default function CandidateDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    candidateApi.getDashboard()
      .then(({ data: payload }) => { setData(payload); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Could not load your dashboard.');
        setData(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const firstName = user?.name?.split(' ')[0] || 'there';
  const best = data?.best_score ?? null;

  const kpis = [
    { label: 'Jobs Applied',    value: data ? String(data.applications_count) : '—',    icon: Briefcase,  accent: 'var(--interactive)', isScore: false },
    { label: 'Interviews Done', value: data ? String(data.completed_interviews) : '—',  icon: Video,      accent: 'var(--cyan)', isScore: false },
    { label: 'Pending',         value: data ? String(data.pending_interviews) : '—',    icon: Clock,      accent: 'var(--warning)', isScore: false },
    // '—' rather than 0: nothing scored yet is not the same as scoring zero.
    { label: 'Best AI Score',   value: best === null ? '—' : String(best),              icon: TrendingUp, accent: best === null ? 'var(--text-muted)' : getScoreColor(best), isScore: true },
  ];

  const upcoming = data?.next_interview ?? null;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Greeting */}
      <motion.div variants={fadeInUp} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:16, marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif', fontSize:26, fontWeight:700, color:'var(--text-primary)', marginBottom:4 }}>Welcome back, {firstName} 👋</h2>
          <p style={{ color:'var(--text-secondary)', fontSize:14 }}>Here's your recruitment journey at a glance.</p>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={() => navigate('/candidate/jobs')} className="btn-ghost" style={{ height:40, fontSize:13 }}><Briefcase size={15}/>Browse Jobs</button>
          <button onClick={() => navigate('/candidate/interview/practice')} className="btn-primary" style={{ height:40, fontSize:13 }}><Zap size={15}/>Practice Interview</button>
        </div>
      </motion.div>

      {error && !loading && (
        <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
          <EmptyState icon={AlertTriangle} title="Dashboard unavailable" description={error} />
        </motion.div>
      )}

      {/* KPI */}
      <motion.div variants={fadeInUp} style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16, marginBottom:28 }}>
        {loading ? [1,2,3,4].map(i => <LoadingSkeleton key={i} variant="card" height={110}/>)
          : kpis.map(k => (
            <motion.div key={k.label} variants={cardHover} initial="rest" whileHover="hover" className="card" style={{ borderLeft:`3px solid ${k.accent}40`, padding:'20px 24px' }}>
              <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:12 }}>
                <p className="kpi-label">{k.label}</p>
                <div style={{ width:36,height:36,borderRadius:10,background:`${k.accent}15`,border:`1px solid ${k.accent}25`,display:'flex',alignItems:'center',justifyContent:'center' }}>
                  <k.icon size={17} color={k.accent}/>
                </div>
              </div>
              <p style={{ fontFamily:'"JetBrains Mono",monospace', fontSize:32, fontWeight:600, color: k.value === '—' ? 'var(--text-muted)' : k.isScore ? k.accent : 'var(--text-primary)', lineHeight:1 }}>{k.value}</p>
            </motion.div>
          ))
        }
      </motion.div>

      {/* Upcoming Interview */}
      {!loading && upcoming && (
        <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
          <div style={{ background:'rgba(0,212,255,0.05)',border:'1px solid rgba(0,212,255,0.18)',borderLeft:'3px solid var(--cyan)',borderRadius:14,padding:'18px 24px',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12 }}>
            <div style={{ display:'flex',alignItems:'center',gap:14 }}>
              <div style={{ width:42,height:42,borderRadius:10,background:'rgba(0,212,255,0.12)',display:'flex',alignItems:'center',justifyContent:'center' }}><Calendar size={20} color="var(--cyan)"/></div>
              <div>
                <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:3 }}>
                  <p style={{ fontFamily:'"Sora",sans-serif', fontSize:15, fontWeight:600, color:'var(--text-primary)' }}>Upcoming Interview</p>
                  <StatusDot color="cyan" pulse/>
                </div>
                <p style={{ fontSize:13, color:'var(--text-secondary)' }}>
                  {upcoming.job_title} · {upcoming.company}
                  {upcoming.scheduled_at ? ` · ${formatDate(upcoming.scheduled_at)}` : ''}
                </p>
              </div>
            </div>
            <button onClick={() => navigate(`/candidate/interview/live/${upcoming.interview_id}`)} className="btn-primary" style={{ height:40,fontSize:13 }}>Join Interview <ArrowRight size={15}/></button>
          </div>
        </motion.div>
      )}

      {/* Grid */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 360px', gap:20 }}>
        {/* Applications Table */}
        <motion.div variants={fadeInUp}>
          <div className="card" style={{ padding:0, overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
              <div style={{ display:'flex',alignItems:'center',gap:10 }}><FileText size={17} color="var(--interactive)"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Recent Applications</h3></div>
              <button onClick={() => navigate('/candidate/applications')} style={{ background:'none',border:'none',color:'var(--cyan)',fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',gap:4 }}>View all<ArrowRight size={13}/></button>
            </div>
            {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={4}/></div>
              : !data?.recent_applications.length ? <EmptyState icon={Briefcase} title="No applications yet" description="Start applying to jobs."/>
              : (
                <table style={{ width:'100%',borderCollapse:'collapse' }}>
                  <thead><tr>
                    <th className="table-header-cell">POSITION</th>
                    <th className="table-header-cell">STATUS</th>
                    <th className="table-header-cell">SCORE</th>
                    <th className="table-header-cell">APPLIED</th>
                  </tr></thead>
                  <tbody>
                    {data.recent_applications.map(app => {
                      const sc = statusConfig[app.status] || statusConfig.pending;
                      return (
                        <tr key={app.application_id} className="table-row" onClick={() => navigate('/candidate/applications')} style={{ cursor:'pointer' }}>
                          <td className="table-cell">
                            <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                              <CompanyLogo name={app.company} size={32}/>
                              <div><p style={{ fontWeight:500,fontSize:14,color:'var(--text-primary)' }}>{app.job_title}</p><p style={{ fontSize:12,color:'var(--text-muted)' }}>{app.company}</p></div>
                            </div>
                          </td>
                          <td className="table-cell"><Badge variant={sc.variant}><StatusDot color={sc.dot}/>&nbsp;{sc.label}</Badge></td>
                          <td className="table-cell">{app.score !== null ? <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:14,fontWeight:600,color:getScoreColor(app.score) }}>{app.score}</span> : <span style={{ color:'var(--text-muted)' }}>—</span>}</td>
                          <td className="table-cell" style={{ color:'var(--text-secondary)',fontSize:13 }}>{formatRelativeTime(app.applied_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            }
          </div>
        </motion.div>

        {/* Right column */}
        <div style={{ display:'flex',flexDirection:'column',gap:20 }}>
          {/* AI Score */}
          <motion.div variants={fadeInUp} className="card-glowing" style={{ textAlign:'center',padding:28 }}>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'center',gap:8,marginBottom:20 }}><AIBadge label="AI Performance"/></div>
            {loading ? <LoadingSkeleton variant="custom" height={120} width={120}/>
              : best === null ? (
                <>
                  <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:40,fontWeight:600,color:'var(--text-muted)',lineHeight:1,padding:'28px 0' }}>—</p>
                  <p style={{ fontSize:13,color:'var(--text-secondary)' }}>Complete an interview to get your first AI score.</p>
                </>
              ) : (
                <>
                  <ScoreRing score={best} size={120}/>
                  <p style={{ marginTop:16,fontSize:13,color:'var(--text-secondary)' }}>Your best AI interview score</p>
                </>
              )
            }
            {!loading && (
              <button onClick={() => navigate('/candidate/interviews')} className="btn-ghost" style={{ marginTop:16,width:'100%',justifyContent:'center',height:38,fontSize:13 }}>View All Interviews</button>
            )}
          </motion.div>

          {/* Interview Results */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'16px 20px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',gap:8 }}>
              <Video size={16} color="var(--cyan)"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'var(--text-primary)' }}>Interview Results</h3>
            </div>
            {loading ? <div style={{ padding:20 }}><LoadingSkeleton variant="text" count={2}/></div>
              : !data?.recent_interviews.length ? <EmptyState icon={Video} title="No interviews yet" description="Complete an interview to see results."/>
              : data.recent_interviews.map(iv => (
                <div key={iv.interview_id} onClick={() => navigate(`/candidate/interview/${iv.interview_id}/feedback`)}
                  style={{ padding:'14px 20px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',gap:12,cursor:'pointer' }}
                  onMouseEnter={e=>(e.currentTarget.style.background='rgba(0,212,255,0.02)')}
                  onMouseLeave={e=>(e.currentTarget.style.background='')}
                >
                  {iv.score === null
                    ? <div style={{ width:50,height:50,borderRadius:'50%',border:'2px dashed rgba(var(--neutral-rgb),0.10)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:10,color:'var(--text-muted)' }}>AI…</div>
                    : <ScoreRing score={iv.score} size={50} strokeWidth={5}/>}
                  <div style={{ flex:1,minWidth:0 }}>
                    <p style={{ fontSize:13,fontWeight:500,color:'var(--text-primary)',marginBottom:2 }}>{iv.job_title}</p>
                    <p style={{ fontSize:11,color:'var(--text-muted)' }}>
                      {iv.company}{iv.completed_at ? ` · ${formatDate(iv.completed_at)}` : ''}
                    </p>
                    {iv.confidence_label && (
                      <p style={{ fontSize:10,color:iv.confidence_label === 'Confident' ? 'var(--success)' : 'var(--warning)',marginTop:2 }}>{iv.confidence_label}</p>
                    )}
                  </div>
                  <ArrowRight size={14} color="var(--text-muted)"/>
                </div>
              ))
            }
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
