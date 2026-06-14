// src/pages/hr/Dashboard.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Users, TrendingUp, Clock, Plus, ArrowRight, Eye } from 'lucide-react';
import { staggerContainer, fadeInUp, cardHover } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { hrApi } from '../../api/hr.api';
import { formatDate, formatRelativeTime } from '../../utils/formatters';
import { getScoreColor } from '../../utils/scoreHelpers';
import { useAuthStore } from '../../store/authStore';

const MOCK = {
  stats: { totalJobs:12, totalApplicants:284, interviewsToday:23, avgScore:72 },
  recentJobs: [
    { id:'j1', title:'Senior React Developer', applicants:45, status:'active', aiEnabled:true, deadline: new Date(Date.now()+14*86400000).toISOString() },
    { id:'j2', title:'Full Stack Engineer',    applicants:32, status:'active', aiEnabled:true, deadline: new Date(Date.now()+7*86400000).toISOString()  },
    { id:'j3', title:'DevOps Engineer',        applicants:12, status:'active', aiEnabled:false,deadline: new Date(Date.now()+21*86400000).toISOString() },
  ],
  topCandidates: [
    { id:'c1', name:'Asad Asghar',      jobTitle:'Senior React Developer', score:92, company:'NexaTech' },
    { id:'c2', name:'Mudassar Nawaz',       jobTitle:'Full Stack Engineer',    score:88, company:'ByteWave'  },
    { id:'c3', name:'Muhammad Awais',     jobTitle:'DevOps Engineer',        score:81, company:'Apex Labs' },
    { id:'c4', name:'Zara Malik',      jobTitle:'Senior React Developer', score:79, company:'NexaTech'  },
  ],
  recentActivity: [
    { text:'Asad Asghar completed interview for Senior React Dev', time: new Date(Date.now()-1800000).toISOString(),  type:'interview' },
    { text:'New application: Mudassar Nawaz → Full Stack Engineer',    time: new Date(Date.now()-3600000).toISOString(),  type:'apply'     },
    { text:'Job posted: DevOps Engineer',                         time: new Date(Date.now()-7200000).toISOString(),  type:'job'       },
    { text:'Muhammad Awais shortlisted for DevOps Engineer',         time: new Date(Date.now()-14400000).toISOString(), type:'shortlist' },
  ],
};

export default function HRDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState<typeof MOCK|null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    hrApi.getDashboard().then((r:any) => setData(r.data)).catch(() => setData(MOCK)).finally(() => setLoading(false));
  }, []);

  const kpis = [
    { label:'Active Jobs',         value: data?.stats.totalJobs ?? 0,        icon:Briefcase,  accent:'#2563EB' },
    { label:'Total Applicants',    value: data?.stats.totalApplicants ?? 0,   icon:Users,      accent:'#00D4FF' },
    { label:'Interviews Today',    value: data?.stats.interviewsToday ?? 0,   icon:Clock,      accent:'#F59E0B' },
    { label:'Avg AI Score',        value: data?.stats.avgScore ?? 0,          icon:TrendingUp, accent: getScoreColor(data?.stats.avgScore??0), isScore:true },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Header */}
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>HR Dashboard</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>Welcome back, {user?.name?.split(' ')[0]}. Here's today's overview.</p>
        </div>
        <button onClick={() => navigate('/hr/jobs/create')} className="btn-primary" style={{ height:42,fontSize:13 }}>
          <Plus size={15}/> Post New Job
        </button>
      </motion.div>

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
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:32,fontWeight:600,color:(k as any).isScore?k.accent:'#E8F0FF',lineHeight:1 }}>{k.value}</p>
          </motion.div>
        ))}
      </motion.div>

      {/* Main Grid */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 340px',gap:20 }}>
        {/* Left */}
        <div style={{ display:'flex',flexDirection:'column',gap:20 }}>
          {/* Active Jobs */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
              <div style={{ display:'flex',alignItems:'center',gap:10 }}><Briefcase size={17} color="#2563EB"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Active Jobs</h3></div>
              <button onClick={() => navigate('/hr/jobs')} style={{ background:'none',border:'none',color:'#00D4FF',fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',gap:4 }}>View all<ArrowRight size={13}/></button>
            </div>
            {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={3}/></div> : (
              <table style={{ width:'100%',borderCollapse:'collapse' }}>
                <thead><tr><th className="table-header-cell">JOB</th><th className="table-header-cell">TYPE</th><th className="table-header-cell">APPLICANTS</th><th className="table-header-cell">DEADLINE</th><th className="table-header-cell">ACTION</th></tr></thead>
                <tbody>
                  {data?.recentJobs.map(j => (
                    <tr key={j.id} className="table-row">
                      <td className="table-cell">
                        <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                          <p style={{ fontWeight:500,color:'#E8F0FF',fontSize:14 }}>{j.title}</p>
                          {j.aiEnabled && <AIBadge label="AI"/>}
                        </div>
                      </td>
                      <td className="table-cell"><Badge variant="success">Active</Badge></td>
                      <td className="table-cell"><span style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,color:'#00D4FF' }}>{j.applicants}</span></td>
                      <td className="table-cell" style={{ color:'#8BA3C7',fontSize:13 }}>{formatDate(j.deadline)}</td>
                      <td className="table-cell">
                        <div style={{ display:'flex',gap:6 }}>
                          <button onClick={() => navigate(`/hr/jobs/${j.id}/leaderboard`)} className="btn-ghost" style={{ height:30,fontSize:11,padding:'0 10px' }}><Eye size={11}/>Board</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </motion.div>

          {/* Recent Activity */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
              <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Recent Activity</h3>
            </div>
            {data?.recentActivity.map((a,i) => (
              <div key={i} style={{ padding:'12px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
                <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                  <div style={{ width:8,height:8,borderRadius:'50%',background:a.type==='interview'?'#00D4FF':a.type==='shortlist'?'#10B981':a.type==='apply'?'#818CF8':'#2563EB',flexShrink:0 }}/>
                  <p style={{ fontSize:13,color:'#8BA3C7' }}>{a.text}</p>
                </div>
                <span style={{ fontSize:11,color:'#3D5A80',flexShrink:0,marginLeft:12 }}>{formatRelativeTime(a.time)}</span>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Right: Top Candidates */}
        <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden',alignSelf:'start' }}>
          <div style={{ padding:'18px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Top Candidates</h3>
            <button onClick={() => navigate('/hr/shortlisted')} style={{ background:'none',border:'none',color:'#00D4FF',fontSize:12,cursor:'pointer' }}>View all</button>
          </div>
          {loading ? <div style={{ padding:20 }}><LoadingSkeleton variant="text" count={4}/></div>
            : data?.topCandidates.map((c,i) => (
              <div key={c.id} onClick={() => navigate(`/hr/candidates/${c.id}`)}
                style={{ padding:'14px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:12,cursor:'pointer',transition:'background 150ms' }}
                onMouseEnter={e=>(e.currentTarget.style.background='rgba(0,212,255,0.02)')}
                onMouseLeave={e=>(e.currentTarget.style.background='')}
              >
                <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:'#3D5A80',width:20,flexShrink:0 }}>#{i+1}</span>
                <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#00D4FF)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:13,fontWeight:700,color:'#fff',flexShrink:0 }}>
                  {c.name.split(' ').map(n=>n[0]).join('')}
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <p style={{ fontSize:13,fontWeight:500,color:'#E8F0FF',marginBottom:1 }}>{c.name}</p>
                  <p style={{ fontSize:11,color:'#3D5A80',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{c.jobTitle}</p>
                </div>
                <ScoreRing score={c.score} size={44} strokeWidth={4}/>
              </div>
            ))
          }
        </motion.div>
      </div>
    </motion.div>
  );
}
