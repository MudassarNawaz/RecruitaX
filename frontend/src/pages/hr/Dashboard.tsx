// src/pages/hr/Dashboard.tsx
//
// Real data only. The MOCK object this page fell back to invented four named
// candidates with scores of 92/88/81/79 and an activity feed of events that
// never happened — indistinguishable, on screen, from a working install.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Users, TrendingUp, Clock, Plus, ArrowRight, Eye, AlertTriangle, Activity } from 'lucide-react';
import { staggerContainer, fadeInUp, cardHover } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { hrApi } from '../../api/hr.api';
import type { HRDashboardData, HRDashboardActivity } from '../../api/hr.api';
import { formatDate, formatRelativeTime } from '../../utils/formatters';
import { getScoreColor } from '../../utils/scoreHelpers';
import { useAuthStore } from '../../store/authStore';

/** One line of the activity feed, phrased from the row the backend returned. */
const activityText = (a: HRDashboardActivity): string => {
  if (a.kind === 'application') return `${a.who} applied for ${a.what}`;
  if (a.kind === 'interview') return `${a.who} completed the interview for ${a.what}`;
  return `AI scored ${a.who} at ${a.score ?? '—'} for ${a.what}`;
};

const activityColor: Record<HRDashboardActivity['kind'], string> = {
  application: 'var(--violet)',
  interview: 'var(--cyan)',
  score: 'var(--success)',
};

const statusVariant = (status: string): 'success' | 'warning' | 'muted' =>
  status === 'active' ? 'success' : status === 'draft' ? 'warning' : 'muted';

export default function HRDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState<HRDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    hrApi.getDashboard()
      .then(({ data: payload }) => { setData(payload); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Could not load the dashboard.');
        setData(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const avg = data?.stats.avgScore ?? null;

  const kpis = [
    { label:'Active Jobs',      value: data ? String(data.stats.totalJobs) : '—',      icon:Briefcase,  accent:'var(--interactive)', isScore:false },
    { label:'Total Applicants', value: data ? String(data.stats.totalApplicants) : '—',icon:Users,      accent:'var(--cyan)', isScore:false },
    { label:'Interviews Today', value: data ? String(data.stats.interviewsToday) : '—',icon:Clock,      accent:'var(--warning)', isScore:false },
    // A dash, not 0 and not the old hardcoded 75: no scores yet is not an average of zero.
    { label:'Avg AI Score',     value: avg === null ? '—' : String(avg),               icon:TrendingUp, accent: avg === null ? 'var(--text-muted)' : getScoreColor(avg), isScore:true },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Header */}
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28,flexWrap:'wrap',gap:16 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>HR Dashboard</h2>
          <p style={{ color:'var(--text-secondary)',fontSize:14 }}>Welcome back, {user?.name?.split(' ')[0] || 'there'}. Here's today's overview.</p>
        </div>
        <button onClick={() => navigate('/hr/jobs/create')} className="btn-primary" style={{ height:42,fontSize:13 }}>
          <Plus size={15}/> Post New Job
        </button>
      </motion.div>

      {error && !loading && (
        <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
          <EmptyState icon={AlertTriangle} title="Dashboard unavailable" description={error}/>
        </motion.div>
      )}

      {/* KPI */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24 }}>
        {loading ? [1,2,3,4].map(i=><LoadingSkeleton key={i} variant="card" height={110}/>) : kpis.map(k => (
          <motion.div key={k.label} variants={cardHover} initial="rest" whileHover="hover" className="card" style={{ borderLeft:`3px solid ${k.accent}40`,padding:'20px 24px' }}>
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12 }}>
              <p className="kpi-label">{k.label}</p>
              <div style={{ width:36,height:36,borderRadius:10,background:`${k.accent}15`,border:`1px solid ${k.accent}25`,display:'flex',alignItems:'center',justifyContent:'center' }}>
                <k.icon size={17} color={k.accent}/>
              </div>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:32,fontWeight:600,color: k.value === '—' ? 'var(--text-muted)' : k.isScore ? k.accent : 'var(--text-primary)',lineHeight:1 }}>{k.value}</p>
            {k.isScore && data && data.stats.scoredCount > 0 && (
              <p style={{ fontSize:11,color:'var(--text-muted)',marginTop:6 }}>across {data.stats.scoredCount} scored interview{data.stats.scoredCount === 1 ? '' : 's'}</p>
            )}
          </motion.div>
        ))}
      </motion.div>

      {/* Main Grid */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 340px',gap:20 }}>
        {/* Left */}
        <div style={{ display:'flex',flexDirection:'column',gap:20 }}>
          {/* Recent Jobs */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
              <div style={{ display:'flex',alignItems:'center',gap:10 }}><Briefcase size={17} color="var(--interactive)"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Recent Jobs</h3></div>
              <button onClick={() => navigate('/hr/jobs')} style={{ background:'none',border:'none',color:'var(--cyan)',fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',gap:4 }}>View all<ArrowRight size={13}/></button>
            </div>
            {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={3}/></div>
              : !data?.recentJobs.length ? <EmptyState icon={Briefcase} title="No jobs yet" description="Post your first job to start receiving applications."/>
              : (
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%',borderCollapse:'collapse' }}>
                    <thead><tr>
                      {['JOB','STATUS','APPLICANTS','DEADLINE','ACTION'].map(h => <th key={h} className="table-header-cell">{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {data.recentJobs.map(j => (
                        <tr key={j.id} className="table-row">
                          <td className="table-cell">
                            <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                              <p style={{ fontWeight:500,color:'var(--text-primary)',fontSize:14 }}>{j.title}</p>
                              {j.ai_enabled && <AIBadge label="AI"/>}
                            </div>
                          </td>
                          {/* The real status, not an unconditional "Active" badge. */}
                          <td className="table-cell"><Badge variant={statusVariant(j.status)}>{j.status}</Badge></td>
                          <td className="table-cell"><span style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,color:'var(--cyan)' }}>{j.applicants}</span></td>
                          <td className="table-cell" style={{ color:'var(--text-secondary)',fontSize:13 }}>{j.deadline ? formatDate(j.deadline) : '—'}</td>
                          <td className="table-cell">
                            <button onClick={() => navigate(`/hr/jobs/${j.id}/leaderboard`)} className="btn-ghost" style={{ height:30,fontSize:11,padding:'0 10px' }}><Eye size={11}/>Board</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </motion.div>

          {/* Recent Activity */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',gap:10 }}>
              <Activity size={16} color="var(--violet)"/>
              <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Recent Activity</h3>
            </div>
            {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={4}/></div>
              : !data?.recentActivity.length ? <EmptyState icon={Activity} title="No activity yet" description="Applications, interviews and AI scores will appear here."/>
              : data.recentActivity.map((a,i) => (
                <div key={`${a.kind}-${a.at}-${i}`} style={{ padding:'12px 24px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,minWidth:0 }}>
                    <div style={{ width:8,height:8,borderRadius:'50%',background:activityColor[a.kind],flexShrink:0 }}/>
                    <p style={{ fontSize:13,color:'var(--text-secondary)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{activityText(a)}</p>
                  </div>
                  <span style={{ fontSize:11,color:'var(--text-muted)',flexShrink:0 }}>{a.at ? formatRelativeTime(a.at) : ''}</span>
                </div>
              ))
            }
          </motion.div>
        </div>

        {/* Right: Top Candidates */}
        <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden',alignSelf:'start' }}>
          <div style={{ padding:'18px 20px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Top Candidates</h3>
            <button onClick={() => navigate('/hr/shortlisted')} style={{ background:'none',border:'none',color:'var(--cyan)',fontSize:12,cursor:'pointer' }}>View all</button>
          </div>
          {loading ? <div style={{ padding:20 }}><LoadingSkeleton variant="text" count={4}/></div>
            : !data?.topCandidates.length ? <EmptyState icon={Users} title="No scores yet" description="Candidates appear here once the AI has scored an interview."/>
            : data.topCandidates.map((c,i) => (
              <div key={`${c.id}-${i}`} onClick={() => navigate(`/hr/candidates/${c.id}`)}
                style={{ padding:'14px 20px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)',display:'flex',alignItems:'center',gap:12,cursor:'pointer',transition:'background 150ms' }}
                onMouseEnter={e=>(e.currentTarget.style.background='rgba(0,212,255,0.02)')}
                onMouseLeave={e=>(e.currentTarget.style.background='')}
              >
                <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:'var(--text-muted)',width:20,flexShrink:0 }}>#{c.rank ?? i+1}</span>
                <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--cyan))',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:13,fontWeight:700,color:'#fff',flexShrink:0 }}>
                  {c.name.split(' ').map(n=>n[0]).join('').slice(0,2)}
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <p style={{ fontSize:13,fontWeight:500,color:'var(--text-primary)',marginBottom:1 }}>{c.name}</p>
                  <p style={{ fontSize:11,color:'var(--text-muted)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{c.job_title}</p>
                  {c.confidence_label && (
                    <p style={{ fontSize:10,color:c.confidence_label === 'Confident' ? 'var(--success)' : 'var(--warning)',marginTop:2 }}>{c.confidence_label}</p>
                  )}
                </div>
                {c.score === null
                  ? <span style={{ fontSize:11,color:'var(--text-muted)',flexShrink:0 }}>—</span>
                  : <ScoreRing score={c.score} size={44} strokeWidth={4}/>}
              </div>
            ))
          }
        </motion.div>
      </div>
    </motion.div>
  );
}
