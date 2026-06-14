// src/pages/candidate/MyInterviews.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Video, ArrowRight, Calendar, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { interviewsApi } from '../../api/interviews.api';
import { formatDate, formatDateTime } from '../../utils/formatters';

type InterviewStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

interface InterviewRow {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  candidateId: string;
  candidateName: string;
  status: InterviewStatus;
  scheduledAt: string;
  completedAt?: string;
  timeLimitPerQuestion: number;
  totalQuestions: number;
  score?: number;
}

const MOCK: InterviewRow[] = [
  { id:'i1', jobId:'j1', jobTitle:'Senior React Developer', company:'NexaTech Solutions', candidateId:'c1', candidateName:'', status:'completed' as const,   scheduledAt: new Date(Date.now()-86400000).toISOString(), completedAt: new Date(Date.now()-82800000).toISOString(), timeLimitPerQuestion:120, totalQuestions:5, score:84 },
  { id:'i2', jobId:'j2', jobTitle:'Full Stack Engineer',    company:'ByteWave Inc',       candidateId:'c1', candidateName:'', status:'scheduled' as const,   scheduledAt: new Date(Date.now()+3600000).toISOString(),  completedAt:undefined,                                    timeLimitPerQuestion:90,  totalQuestions:4, score:undefined },
  { id:'i3', jobId:'j3', jobTitle:'Node.js Backend Dev',   company:'Apex Labs',          candidateId:'c1', candidateName:'', status:'completed' as const,   scheduledAt: new Date(Date.now()-5*86400000).toISOString(),completedAt: new Date(Date.now()-5*86400000+3600000).toISOString(), timeLimitPerQuestion:120, totalQuestions:6, score:71 },
  { id:'i4', jobId:'j4', jobTitle:'DevOps Engineer',       company:'PixelFlow',          candidateId:'c1', candidateName:'', status:'cancelled' as const,   scheduledAt: new Date(Date.now()-2*86400000).toISOString(),completedAt:undefined,                                    timeLimitPerQuestion:120, totalQuestions:4, score:undefined },
];

const statusMap = {
  scheduled:   { label:'Scheduled',   icon:Clock,         color:'#00D4FF', variant:'ai'      as const },
  in_progress: { label:'In Progress', icon:AlertCircle,   color:'#F59E0B', variant:'warning' as const },
  completed:   { label:'Completed',   icon:CheckCircle,   color:'#10B981', variant:'success' as const },
  cancelled:   { label:'Cancelled',   icon:AlertCircle,   color:'#EF4444', variant:'danger'  as const },
};

export default function MyInterviews() {
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'upcoming'|'completed'>('upcoming');

  useEffect(() => {
    interviewsApi.list().then((r:any) => setInterviews(r.data)).catch(() => setInterviews(MOCK)).finally(() => setLoading(false));
  }, []);

  const upcoming  = interviews.filter(i => i.status === 'scheduled' || i.status === 'in_progress');
  const completed = interviews.filter(i => i.status === 'completed' || i.status === 'cancelled');
  const shown = activeTab === 'upcoming' ? upcoming : completed;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>My Interviews</h2>
        <p style={{ color:'#8BA3C7',fontSize:14 }}>Manage and track your AI interview sessions</p>
      </motion.div>

      {/* Tabs */}
      <motion.div variants={fadeInUp} style={{ display:'flex',gap:0,marginBottom:24,background:'#070F1E',borderRadius:10,padding:4,width:'fit-content',border:'1px solid rgba(255,255,255,0.06)' }}>
        {([['upcoming','Upcoming',upcoming.length],['completed','Completed',completed.length]] as const).map(([tab,label,count]) => (
          <button key={tab} onClick={()=>setActiveTab(tab)} style={{
            padding:'8px 20px',borderRadius:8,border:'none',cursor:'pointer',fontSize:13,fontWeight:500,
            background: activeTab===tab ? '#1B4FD8':'transparent',
            color: activeTab===tab ? '#fff':'#3D5A80',
            display:'flex',alignItems:'center',gap:6,transition:'all 150ms',
          }}>
            {label}
            <span style={{ padding:'1px 8px',borderRadius:10,background:activeTab===tab?'rgba(255,255,255,0.20)':'rgba(255,255,255,0.06)',fontSize:11 }}>{count}</span>
          </button>
        ))}
      </motion.div>

      {/* Cards */}
      {loading ? (
        <div style={{ display:'flex',flexDirection:'column',gap:12 }}>
          {[1,2,3].map(i => <LoadingSkeleton key={i} variant="card" height={130}/>)}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState icon={Video} title={`No ${activeTab} interviews`} description={activeTab==='upcoming' ? 'You have no scheduled interviews. Apply to jobs to get started.' : 'You have no completed interviews yet.'}/>
      ) : (
        <motion.div variants={staggerContainer} style={{ display:'flex',flexDirection:'column',gap:12 }}>
          {shown.map(iv => {
            const sm = statusMap[iv.status];
            const isUpcoming = iv.status === 'scheduled';
            return (
              <motion.div key={iv.id} variants={fadeInUp} className="card" style={{ display:'flex',alignItems:'center',gap:20 }}>
                {iv.score !== undefined
                  ? <ScoreRing score={iv.score} size={70} strokeWidth={6}/>
                  : <div style={{ width:70,height:70,borderRadius:'50%',background:'rgba(255,255,255,0.03)',border:'1px solid rgba(255,255,255,0.06)',display:'flex',alignItems:'center',justifyContent:'center' }}>
                      <Video size={24} color="#3D5A80"/>
                    </div>
                }
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
                    <p style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>{iv.jobTitle}</p>
                    <Badge variant={sm.variant}><sm.icon size={11}/>&nbsp;{sm.label}</Badge>
                  </div>
                  <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:4 }}>
                    <CompanyLogo name={iv.company} size={20}/>
                    <span style={{ fontSize:13,color:'#8BA3C7' }}>{iv.company}</span>
                  </div>
                  <div style={{ display:'flex',gap:16 }}>
                    <span style={{ fontSize:12,color:'#3D5A80',display:'flex',alignItems:'center',gap:4 }}>
                      <Calendar size={12}/>{isUpcoming ? formatDateTime(iv.scheduledAt) : iv.completedAt ? formatDate(iv.completedAt) : formatDate(iv.scheduledAt)}
                    </span>
                    <span style={{ fontSize:12,color:'#3D5A80' }}>{iv.totalQuestions} questions · {iv.timeLimitPerQuestion}s each</span>
                  </div>
                </div>
                <div style={{ display:'flex',gap:10,flexShrink:0 }}>
                  {isUpcoming && (
                    <button onClick={() => navigate(`/candidate/interview/live/${iv.id}`)} className="btn-primary" style={{ height:38,fontSize:13 }}>
                      Start Interview <ArrowRight size={14}/>
                    </button>
                  )}
                  {iv.status === 'completed' && (
                    <button onClick={() => navigate(`/candidate/interview/${iv.id}/feedback`)} className="btn-ghost" style={{ height:38,fontSize:13 }}>
                      View Results <ArrowRight size={14}/>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
}
