// src/pages/candidate/MyInterviews.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Video, ArrowRight, Calendar, CheckCircle, Clock, AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { interviewsApi } from '../../api/interviews.api';
import type { Interview } from '../../types';
import { formatDate, formatDateTime } from '../../utils/formatters';

const statusMap = {
  scheduled:   { label:'Scheduled',   icon:Clock,         color:'var(--cyan)', variant:'ai'      as const },
  in_progress: { label:'In Progress', icon:AlertCircle,   color:'var(--warning)', variant:'warning' as const },
  completed:   { label:'Completed',   icon:CheckCircle,   color:'var(--success)', variant:'success' as const },
  cancelled:   { label:'Cancelled',   icon:AlertCircle,   color:'var(--danger)', variant:'danger'  as const },
};

export default function MyInterviews() {
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'upcoming'|'completed'>('upcoming');

  useEffect(() => {
    interviewsApi.list()
      .then(({ data }) => { setInterviews(data); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        // A fabricated interview would offer a "Start Interview" button that
        // leads nowhere, so a failure shows as a failure.
        setError(err.response?.data?.detail || 'Could not load your interviews.');
        setInterviews([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const upcoming  = interviews.filter(i => i.status === 'scheduled' || i.status === 'in_progress');
  const completed = interviews.filter(i => i.status === 'completed' || i.status === 'cancelled');
  const shown = activeTab === 'upcoming' ? upcoming : completed;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>My Interviews</h2>
        <p style={{ color:'var(--text-secondary)',fontSize:14 }}>Manage and track your AI interview sessions</p>
      </motion.div>

      {/* Tabs */}
      <motion.div variants={fadeInUp} style={{ display:'flex',gap:0,marginBottom:24,background:'var(--deep)',borderRadius:10,padding:4,width:'fit-content',border:'1px solid rgba(var(--neutral-rgb),0.06)' }}>
        {([['upcoming','Upcoming',upcoming.length],['completed','Completed',completed.length]] as const).map(([tab,label,count]) => (
          <button key={tab} onClick={()=>setActiveTab(tab)} style={{
            padding:'8px 20px',borderRadius:8,border:'none',cursor:'pointer',fontSize:13,fontWeight:500,
            background: activeTab===tab ? 'var(--primary)':'transparent',
            color: activeTab===tab ? '#fff':'var(--text-muted)',
            display:'flex',alignItems:'center',gap:6,transition:'all 150ms',
          }}>
            {label}
            <span style={{ padding:'1px 8px',borderRadius:10,background:activeTab===tab?'rgba(var(--neutral-rgb),0.20)':'rgba(var(--neutral-rgb),0.06)',fontSize:11 }}>{count}</span>
          </button>
        ))}
      </motion.div>

      {/* Cards */}
      {loading ? (
        <div style={{ display:'flex',flexDirection:'column',gap:12 }}>
          {[1,2,3].map(i => <LoadingSkeleton key={i} variant="card" height={130}/>)}
        </div>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Interviews unavailable" description={error}/>
      ) : shown.length === 0 ? (
        <EmptyState icon={Video} title={`No ${activeTab} interviews`} description={activeTab==='upcoming' ? 'You have no scheduled interviews. Apply to jobs to get started.' : 'You have no completed interviews yet.'}/>
      ) : (
        <motion.div variants={staggerContainer} style={{ display:'flex',flexDirection:'column',gap:12 }}>
          {shown.map(iv => {
            const sm = statusMap[iv.status];
            const isUpcoming = iv.status === 'scheduled' || iv.status === 'in_progress';
            // "Analysing" is a genuine third state: the interview is done but the
            // AI has not produced a score, so neither a ring nor a blank is honest.
            const analysing = iv.status === 'completed' && iv.score === null;
            return (
              <motion.div key={iv.id} variants={fadeInUp} className="card" style={{ display:'flex',alignItems:'center',gap:20,flexWrap:'wrap' }}>
                {iv.score !== null
                  ? <ScoreRing score={iv.score} size={70} strokeWidth={6}/>
                  : (
                    <div style={{ width:70,height:70,borderRadius:'50%',background:'rgba(var(--neutral-rgb),0.03)',border:'1px solid rgba(var(--neutral-rgb),0.06)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0 }}>
                      {analysing ? <Loader2 size={22} color="var(--cyan)" className="animate-spin"/> : <Video size={24} color="var(--text-muted)"/>}
                    </div>
                  )
                }
                <div style={{ flex:1,minWidth:220 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4,flexWrap:'wrap' }}>
                    <p style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>{iv.jobTitle}</p>
                    <Badge variant={sm.variant}><sm.icon size={11}/>&nbsp;{sm.label}</Badge>
                    {iv.confidenceLabel && (
                      <Badge variant={iv.confidenceLabel === 'Confident' ? 'success' : 'warning'}>{iv.confidenceLabel}</Badge>
                    )}
                  </div>
                  <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:4 }}>
                    <CompanyLogo name={iv.company} size={20}/>
                    <span style={{ fontSize:13,color:'var(--text-secondary)' }}>{iv.company}</span>
                  </div>
                  <div style={{ display:'flex',gap:16,flexWrap:'wrap' }}>
                    <span style={{ fontSize:12,color:'var(--text-muted)',display:'flex',alignItems:'center',gap:4 }}>
                      <Calendar size={12}/>
                      {isUpcoming
                        ? (iv.scheduledAt ? formatDateTime(iv.scheduledAt) : 'Not scheduled')
                        : iv.completedAt ? formatDate(iv.completedAt) : iv.scheduledAt ? formatDate(iv.scheduledAt) : '—'}
                    </span>
                    <span style={{ fontSize:12,color:'var(--text-muted)' }}>
                      {iv.totalQuestions} question{iv.totalQuestions === 1 ? '' : 's'} · {iv.timeLimitPerQuestion}s each
                      {iv.status !== 'scheduled' && ` · ${iv.answeredQuestions} answered`}
                    </span>
                    {analysing && (
                      <span style={{ fontSize:12,color:'var(--cyan)' }}>AI analysis in progress…</span>
                    )}
                  </div>
                </div>
                <div style={{ display:'flex',gap:10,flexShrink:0 }}>
                  {isUpcoming && (
                    <button onClick={() => navigate(`/candidate/interview/live/${iv.id}`)} className="btn-primary" style={{ height:38,fontSize:13 }}>
                      {iv.status === 'in_progress' ? 'Resume' : 'Start'} Interview <ArrowRight size={14}/>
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
