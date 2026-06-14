// src/pages/candidate/Dashboard.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Video, FileText, TrendingUp, ArrowRight, Calendar, Clock, Zap } from 'lucide-react';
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

interface DashboardView {
  stats: {
    appliedJobs: number;
    interviewsCompleted: number;
    pendingInterviews: number;
    bestScore: number;
  };
  upcomingInterview: {
    id: string;
    jobTitle: string;
    company: string;
    scheduledAt: string;
  } | null;
  recentApplications: Array<{
    id: string;
    jobTitle: string;
    company: string;
    status: string;
    appliedAt: string;
    score?: number;
  }>;
  recentInterviews: Array<{
    id: string;
    jobTitle: string;
    company: string;
    completedAt: string;
    score: number;
  }>;
}

const MOCK: DashboardView = {
  stats: { appliedJobs: 8, interviewsCompleted: 3, pendingInterviews: 1, bestScore: 84 },
  upcomingInterview: { id: 'iv-001', jobTitle: 'Senior React Developer', company: 'NexaTech Solutions', scheduledAt: new Date(Date.now() + 2 * 3600000).toISOString() },
  recentApplications: [
    { id: 'a1', jobTitle: 'Full Stack Engineer', company: 'AlphaCore',  status: 'shortlisted',        appliedAt: new Date(Date.now() - 86400000).toISOString(),   score: 82 },
    { id: 'a2', jobTitle: 'React Developer',      company: 'ByteWave',  status: 'under_review',       appliedAt: new Date(Date.now() - 2*86400000).toISOString(), score: undefined },
    { id: 'a3', jobTitle: 'Frontend Engineer',    company: 'CloudMind', status: 'interview_scheduled', appliedAt: new Date(Date.now() - 3*86400000).toISOString(), score: undefined },
    { id: 'a4', jobTitle: 'UI/UX Developer',      company: 'PixelFlow', status: 'pending',            appliedAt: new Date(Date.now() - 5*86400000).toISOString(), score: undefined },
  ],
  recentInterviews: [
    { id: 'i1', jobTitle: 'Senior React Developer', company: 'NexaTech',  completedAt: new Date(Date.now() - 86400000).toISOString(),   score: 84 },
    { id: 'i2', jobTitle: 'Node.js Backend Dev',    company: 'Apex Labs', completedAt: new Date(Date.now() - 4*86400000).toISOString(), score: 71 },
  ],
};

const mapDashboard = (stats: DashboardStats): DashboardView => ({
  ...MOCK,
  stats: {
    appliedJobs: stats.applications_count,
    interviewsCompleted: stats.completed_interviews,
    pendingInterviews: stats.pending_interviews,
    bestScore: MOCK.stats.bestScore,
  },
  upcomingInterview: stats.next_interview
    ? {
      id: stats.next_interview.interview_id,
      jobTitle: stats.next_interview.job_title,
      company: 'RecruitaX',
      scheduledAt: stats.next_interview.scheduled_at,
    }
    : null,
});

const statusConfig: Record<string, { label: string; variant: 'success'|'warning'|'danger'|'ai'|'muted'; dot: 'green'|'cyan'|'amber'|'red'|'muted' }> = {
  pending:             { label: 'Applied',     variant: 'muted',   dot: 'muted' },
  under_review:        { label: 'In Review',   variant: 'warning', dot: 'amber' },
  interview_scheduled: { label: 'Scheduled',   variant: 'ai',      dot: 'cyan'  },
  shortlisted:         { label: 'Shortlisted', variant: 'success', dot: 'green' },
  rejected:            { label: 'Rejected',    variant: 'danger',  dot: 'red'   },
};

export default function CandidateDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    candidateApi.getDashboard().then(r => setData(mapDashboard(r.data))).catch(() => setData(MOCK)).finally(() => setLoading(false));
  }, []);

  const firstName = user?.name?.split(' ')[0] || 'there';
  const kpis = [
    { label: 'Jobs Applied',       value: data?.stats.appliedJobs ?? 0,           icon: Briefcase,  accent: '#2563EB', isScore: false },
    { label: 'Interviews Done',    value: data?.stats.interviewsCompleted ?? 0,    icon: Video,      accent: '#00D4FF', isScore: false },
    { label: 'Pending',            value: data?.stats.pendingInterviews ?? 0,      icon: Clock,      accent: '#F59E0B', isScore: false },
    { label: 'Best AI Score',      value: data?.stats.bestScore ?? 0,              icon: TrendingUp, accent: getScoreColor(data?.stats.bestScore ?? 0), isScore: true },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Greeting */}
      <motion.div variants={fadeInUp} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:16, marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif', fontSize:26, fontWeight:700, color:'#E8F0FF', marginBottom:4 }}>Welcome back, {firstName} 👋</h2>
          <p style={{ color:'#8BA3C7', fontSize:14 }}>Here's your recruitment journey at a glance.</p>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={() => navigate('/candidate/jobs')} className="btn-ghost" style={{ height:40, fontSize:13 }}><Briefcase size={15}/>Browse Jobs</button>
          <button onClick={() => navigate('/candidate/interview/practice')} className="btn-primary" style={{ height:40, fontSize:13 }}><Zap size={15}/>Practice Interview</button>
        </div>
      </motion.div>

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
              <p style={{ fontFamily:'"JetBrains Mono",monospace', fontSize:32, fontWeight:600, color: k.isScore ? k.accent : '#E8F0FF', lineHeight:1 }}>{k.value}</p>
            </motion.div>
          ))
        }
      </motion.div>

      {/* Upcoming Interview */}
      {!loading && data?.upcomingInterview && (
        <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
          <div style={{ background:'rgba(0,212,255,0.05)',border:'1px solid rgba(0,212,255,0.18)',borderLeft:'3px solid #00D4FF',borderRadius:14,padding:'18px 24px',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12 }}>
            <div style={{ display:'flex',alignItems:'center',gap:14 }}>
              <div style={{ width:42,height:42,borderRadius:10,background:'rgba(0,212,255,0.12)',display:'flex',alignItems:'center',justifyContent:'center' }}><Calendar size={20} color="#00D4FF"/></div>
              <div>
                <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:3 }}>
                  <p style={{ fontFamily:'"Sora",sans-serif', fontSize:15, fontWeight:600, color:'#E8F0FF' }}>Upcoming Interview</p>
                  <StatusDot color="cyan" pulse/>
                </div>
                <p style={{ fontSize:13, color:'#8BA3C7' }}>{data.upcomingInterview.jobTitle} · {data.upcomingInterview.company}</p>
              </div>
            </div>
            <button onClick={() => navigate(`/candidate/interview/live/${data.upcomingInterview!.id}`)} className="btn-primary" style={{ height:40,fontSize:13 }}>Join Interview <ArrowRight size={15}/></button>
          </div>
        </motion.div>
      )}

      {/* Grid */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 360px', gap:20 }}>
        {/* Applications Table */}
        <motion.div variants={fadeInUp}>
          <div className="card" style={{ padding:0, overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
              <div style={{ display:'flex',alignItems:'center',gap:10 }}><FileText size={17} color="#2563EB"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Recent Applications</h3></div>
              <button onClick={() => navigate('/candidate/applications')} style={{ background:'none',border:'none',color:'#00D4FF',fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',gap:4 }}>View all<ArrowRight size={13}/></button>
            </div>
            {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={4}/></div>
              : !data?.recentApplications.length ? <EmptyState icon={Briefcase} title="No applications yet" description="Start applying to jobs."/>
              : (
                <table style={{ width:'100%',borderCollapse:'collapse' }}>
                  <thead><tr>
                    <th className="table-header-cell">POSITION</th>
                    <th className="table-header-cell">STATUS</th>
                    <th className="table-header-cell">SCORE</th>
                    <th className="table-header-cell">APPLIED</th>
                  </tr></thead>
                  <tbody>
                    {data?.recentApplications.map(app => {
                      const sc = statusConfig[app.status] || statusConfig.pending;
                      return (
                        <tr key={app.id} className="table-row" onClick={() => navigate('/candidate/applications')} style={{ cursor:'pointer' }}>
                          <td className="table-cell">
                            <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                              <CompanyLogo name={app.company} size={32}/>
                              <div><p style={{ fontWeight:500,fontSize:14,color:'#E8F0FF' }}>{app.jobTitle}</p><p style={{ fontSize:12,color:'#3D5A80' }}>{app.company}</p></div>
                            </div>
                          </td>
                          <td className="table-cell"><Badge variant={sc.variant}><StatusDot color={sc.dot}/>&nbsp;{sc.label}</Badge></td>
                          <td className="table-cell">{app.score ? <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:14,fontWeight:600,color:getScoreColor(app.score) }}>{app.score}</span> : <span style={{ color:'#3D5A80' }}>—</span>}</td>
                          <td className="table-cell" style={{ color:'#8BA3C7',fontSize:13 }}>{formatRelativeTime(app.appliedAt)}</td>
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
              : <>
                <ScoreRing score={data?.stats.bestScore ?? 0} size={120}/>
                <p style={{ marginTop:16,fontSize:13,color:'#8BA3C7' }}>Your best AI interview score</p>
                <button onClick={() => navigate('/candidate/interviews')} className="btn-ghost" style={{ marginTop:16,width:'100%',justifyContent:'center',height:38,fontSize:13 }}>View All Interviews</button>
              </>
            }
          </motion.div>

          {/* Interview Results */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'16px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:8 }}>
              <Video size={16} color="#00D4FF"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>Interview Results</h3>
            </div>
            {loading ? <div style={{ padding:20 }}><LoadingSkeleton variant="text" count={2}/></div>
              : !data?.recentInterviews.length ? <EmptyState icon={Video} title="No interviews yet" description="Complete an interview to see results."/>
              : data?.recentInterviews.map(iv => (
                <div key={iv.id} onClick={() => navigate(`/candidate/interview/${iv.id}/feedback`)}
                  style={{ padding:'14px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:12,cursor:'pointer' }}
                  onMouseEnter={e=>(e.currentTarget.style.background='rgba(0,212,255,0.02)')}
                  onMouseLeave={e=>(e.currentTarget.style.background='')}
                >
                  <ScoreRing score={iv.score} size={50} strokeWidth={5}/>
                  <div style={{ flex:1 }}>
                    <p style={{ fontSize:13,fontWeight:500,color:'#E8F0FF',marginBottom:2 }}>{iv.jobTitle}</p>
                    <p style={{ fontSize:11,color:'#3D5A80' }}>{iv.company} · {formatDate(iv.completedAt)}</p>
                  </div>
                  <ArrowRight size={14} color="#3D5A80"/>
                </div>
              ))
            }
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
