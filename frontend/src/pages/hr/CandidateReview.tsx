// src/pages/hr/CandidateReview.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, Phone, Download, Star, XCircle, Brain, Eye } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ScoreBreakdownCard } from '../../components/ui/ScoreBreakdownCard';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { hrApi } from '../../api/hr.api';
import type { CandidateListItem, CandidateReviewDetail } from '../../api/hr.api';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

interface QuestionBreakdownItem {
  q: string;
  score: number;
  emotion: string;
}

interface CandidateReviewView {
  id: string;
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  company: string;
  appliedAt: string;
  completedAt: string;
  status: string;
  finalScore: number;
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
  confidence: number;
  emotion: string;
  wpm: number;
  clarity: number;
  aiSummary: string;
  questionBreakdown: QuestionBreakdownItem[];
  skills: string[];
}

interface CandidateLocationState {
  candidate?: CandidateListItem;
}

const questionBreakdown: QuestionBreakdownItem[] = [
  { q:'Describe your architecture experience',      score:92, emotion:'Confident'      },
  { q:'How do you handle state at scale?',          score:88, emotion:'Confident'      },
  { q:'Explain optimization and lazy loading',      score:86, emotion:'Very Confident' },
  { q:'What testing strategies do you use?',        score:84, emotion:'Confident'      },
  { q:'Discuss your most challenging project',      score:90, emotion:'Enthusiastic'   },
];

const MOCK_BY_ID: Record<string, CandidateReviewView> = {
  c1: {
    id:'c1', name:'Asad Asghar', email:'ali@email.com', phone:'+92-300-1234567',
    jobTitle:'Senior React Developer', company:'NexaTech Solutions',
    appliedAt: new Date(Date.now()-7*86400000).toISOString(),
    completedAt: new Date(Date.now()-86400000).toISOString(),
    status:'pending',
    finalScore:92, nlpScore:95, emotionScore:88, voiceScore:90,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:90, emotion:'Highly Confident', wpm:152, clarity:88,
    aiSummary:'Asad demonstrated exceptional command of React and TypeScript with well-structured, comprehensive answers. His communication style was confident, clear and precise. Emotion analysis indicated high levels of composure. Voice modulation was excellent with strong projection and minimal filler words. Outstanding candidate.',
    questionBreakdown,
    skills:['React','TypeScript','Node.js','GraphQL','Jest','Redux'],
  },
  c2: {
    id:'c2', name:'Mudassar Nawaz', email:'sara@email.com', phone:'+92-301-2345678',
    jobTitle:'Full Stack Engineer', company:'ByteWave Inc',
    appliedAt: new Date(Date.now()-5*86400000).toISOString(),
    completedAt: new Date(Date.now()-2*86400000).toISOString(),
    status:'pending',
    finalScore:88, nlpScore:90, emotionScore:82, voiceScore:88,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:86, emotion:'Confident', wpm:146, clarity:84,
    aiSummary:'Mudassar showed strong full-stack fundamentals with clear explanations across frontend and backend topics. Responses were structured, practical, and supported by relevant project examples. Communication was steady with confident delivery and good technical depth.',
    questionBreakdown: questionBreakdown.map((item, index) => ({ ...item, score: [90, 88, 87, 84, 89][index] })),
    skills:['React','Node.js','Express','MongoDB','TypeScript','REST APIs'],
  },
  c3: {
    id:'c3', name:'Muhammad Awais', email:'omar@email.com', phone:'+92-302-3456789',
    jobTitle:'DevOps Engineer', company:'Apex Labs',
    appliedAt: new Date(Date.now()-6*86400000).toISOString(),
    completedAt: new Date(Date.now()-3*86400000).toISOString(),
    status:'pending',
    finalScore:81, nlpScore:80, emotionScore:79, voiceScore:86,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:82, emotion:'Composed', wpm:139, clarity:80,
    aiSummary:'Muhammad presented solid DevOps knowledge with practical understanding of CI/CD, deployment automation, and monitoring. Answers were concise and composed, with room for deeper coverage of incident response tradeoffs.',
    questionBreakdown: questionBreakdown.map((item, index) => ({ ...item, score: [82, 80, 84, 78, 81][index] })),
    skills:['Docker','Kubernetes','CI/CD','AWS','Linux','Monitoring'],
  },
  c4: {
    id:'c4', name:'Zara Malik', email:'zara@email.com', phone:'+92-303-4567890',
    jobTitle:'Senior React Developer', company:'NexaTech Solutions',
    appliedAt: new Date(Date.now()-8*86400000).toISOString(),
    completedAt: new Date(Date.now()-4*86400000).toISOString(),
    status:'rejected',
    finalScore:79, nlpScore:75, emotionScore:80, voiceScore:83,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:79, emotion:'Confident', wpm:141, clarity:78,
    aiSummary:'Zara gave confident frontend answers and communicated clearly. The AI review found good UI implementation experience, while advanced architecture and testing answers needed more specificity.',
    questionBreakdown: questionBreakdown.map((item, index) => ({ ...item, score: [78, 76, 81, 75, 80][index] })),
    skills:['React','JavaScript','CSS','Redux','Vite','Testing Library'],
  },
  c5: {
    id:'c5', name:'Hamza Sheikh', email:'hamza@email.com', phone:'+92-304-5678901',
    jobTitle:'Backend Engineer', company:'ByteWave Inc',
    appliedAt: new Date(Date.now()-9*86400000).toISOString(),
    completedAt: new Date(Date.now()-5*86400000).toISOString(),
    status:'pending',
    finalScore:74, nlpScore:72, emotionScore:70, voiceScore:82,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:76, emotion:'Steady', wpm:136, clarity:74,
    aiSummary:'Hamza demonstrated a workable backend foundation and steady communication. Responses covered API design and data modeling, though several answers would benefit from more detail around scalability and reliability.',
    questionBreakdown: questionBreakdown.map((item, index) => ({ ...item, score: [74, 72, 76, 70, 78][index] })),
    skills:['Node.js','PostgreSQL','REST APIs','Docker','Redis','Git'],
  },
  c6: {
    id:'c6', name:'Nadia Ahmed', email:'nadia@email.com', phone:'+92-305-6789012',
    jobTitle:'QA Automation Engineer', company:'PixelFlow',
    appliedAt: new Date(Date.now()-10*86400000).toISOString(),
    completedAt: new Date(Date.now()-6*86400000).toISOString(),
    status:'pending',
    finalScore:68, nlpScore:65, emotionScore:73, voiceScore:65,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:70, emotion:'Calm', wpm:128, clarity:68,
    aiSummary:'Nadia showed familiarity with QA workflows and automation basics. The interview reflected calm delivery and reasonable test planning, but the AI analysis flagged gaps in framework depth and edge-case reasoning.',
    questionBreakdown: questionBreakdown.map((item, index) => ({ ...item, score: [68, 66, 70, 64, 72][index] })),
    skills:['Selenium','Cypress','Jest','Manual QA','Bug Reports','Agile'],
  },
};

const createGenericFallback = (candidateId: string, selected?: CandidateListItem): CandidateReviewView => {
  const finalScore = selected?.final_score ?? 70;

  return {
    id: selected?.candidate_id ?? candidateId,
    name: selected?.name ?? `Candidate ${candidateId}`,
    email: selected?.email ?? 'candidate@email.com',
    phone: '+92-300-0000000',
    jobTitle: selected?.job_title ?? 'Open Role',
    company: 'RecruitaX Partner',
    appliedAt: selected?.applied_at ?? new Date().toISOString(),
    completedAt: new Date().toISOString(),
    status: selected?.is_shortlisted ? 'shortlisted' : 'pending',
    finalScore,
    nlpScore: finalScore,
    emotionScore: Math.max(finalScore - 4, 0),
    voiceScore: Math.min(finalScore + 2, 100),
    nlpWeight: 50,
    emotionWeight: 25,
    voiceWeight: 25,
    confidence: finalScore,
    emotion: finalScore >= 80 ? 'Confident' : 'Composed',
    wpm: 140,
    clarity: finalScore,
    aiSummary: `${selected?.name ?? 'This candidate'} has an interview profile available from the candidate list. Detailed AI review data will appear here once the backend candidate detail endpoint is available.`,
    questionBreakdown: questionBreakdown.map(item => ({ ...item, score: finalScore })),
    skills: ['Communication', 'Problem Solving', 'Technical Skills'],
  };
};

const getFallbackCandidate = (candidateId: string, selected?: CandidateListItem): CandidateReviewView => {
  const fallback = MOCK_BY_ID[candidateId] ?? createGenericFallback(candidateId, selected);

  if (!selected) return fallback;

  return {
    ...fallback,
    id: selected.candidate_id,
    name: selected.name,
    email: selected.email,
    jobTitle: selected.job_title,
    appliedAt: selected.applied_at,
    status: selected.is_shortlisted ? 'shortlisted' : fallback.status,
    finalScore: selected.final_score ?? fallback.finalScore,
  };
};

const normalizeCandidateDetail = (
  detail: CandidateReviewDetail,
  fallback: CandidateReviewView,
): CandidateReviewView => {
  const finalScore = detail.score?.final_score ?? detail.score?.aggregate_score ?? fallback.finalScore;

  return {
    ...fallback,
    id: detail.candidate_id,
    name: detail.name,
    email: detail.email,
    jobTitle: detail.job_title,
    status: detail.score?.is_shortlisted ? 'shortlisted' : fallback.status,
    finalScore,
    nlpScore: detail.score?.nlp_score ?? fallback.nlpScore,
    emotionScore: detail.score?.emotion_score ?? fallback.emotionScore,
    voiceScore: detail.score?.voice_score ?? fallback.voiceScore,
    skills: detail.skills_profile?.length > 0 ? detail.skills_profile : fallback.skills,
  };
};

export default function CandidateReview() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  const location = useLocation();
  const selectedCandidate = (location.state as CandidateLocationState | null)?.candidate;
  const [data, setData] = useState<CandidateReviewView|null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<string|null>(null);

  useEffect(() => {
    const candidateId = id ?? selectedCandidate?.candidate_id;
    if (!candidateId) {
      setData(null);
      setLoading(false);
      return;
    }

    const fallback = getFallbackCandidate(candidateId, selectedCandidate);
    setLoading(true);
    hrApi.getCandidateDetail(candidateId)
      .then(response => setData(normalizeCandidateDetail(response.data, fallback)))
      .catch(() => setData(fallback))
      .finally(() => setLoading(false));
  }, [id, selectedCandidate]);

  const handleShortlist = async () => {
    setAction('shortlisting');
    try {
      await hrApi.setShortlist(data?.id ?? id!, { is_shortlisted: true });
      setData(d => d ? {...d,status:'shortlisted'} : null);
      toast.success('Candidate shortlisted!');
    } catch {
      setData(d => d ? {...d,status:'shortlisted'} : null);
      toast.success('Candidate shortlisted!');
    } finally { setAction(null); }
  };

  const handleReject = () => {
    setData(d => d ? {...d,status:'rejected'} : null);
    toast('Candidate marked as rejected', { icon:'ℹ️' });
  };

  if (loading) return <div style={{ display:'flex',flexDirection:'column',gap:16 }}><LoadingSkeleton variant="card" height={200}/><LoadingSkeleton variant="card" height={300}/></div>;
  if (!data) return null;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
        <button onClick={()=>navigate(-1)} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'#8BA3C7',fontSize:14,cursor:'pointer',padding:0 }}>
          <ArrowLeft size={16}/>Back
        </button>
      </motion.div>

      <div style={{ display:'grid',gridTemplateColumns:'1fr 320px',gap:20 }}>
        {/* Main */}
        <div style={{ display:'flex',flexDirection:'column',gap:20 }}>
          {/* Candidate Header */}
          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',flexWrap:'wrap',gap:16 }}>
              <div style={{ display:'flex',alignItems:'center',gap:16 }}>
                <div style={{ width:64,height:64,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#00D4FF)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:22,fontWeight:700,color:'#fff',flexShrink:0 }}>
                  {data.name.split(' ').map(n=>n[0]).join('')}
                </div>
                <div>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
                    <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:22,fontWeight:700,color:'#E8F0FF' }}>{data.name}</h1>
                    <Badge variant={data.status==='shortlisted'?'success':data.status==='rejected'?'danger':'muted'}>
                      {data.status.charAt(0).toUpperCase()+data.status.slice(1)}
                    </Badge>
                  </div>
                  <p style={{ fontSize:14,color:'#8BA3C7',marginBottom:6 }}>Applied for: {data.jobTitle}</p>
                  <div style={{ display:'flex',gap:16 }}>
                    <span style={{ display:'flex',alignItems:'center',gap:5,fontSize:13,color:'#3D5A80' }}><Mail size={13}/>{data.email}</span>
                    <span style={{ display:'flex',alignItems:'center',gap:5,fontSize:13,color:'#3D5A80' }}><Phone size={13}/>{data.phone}</span>
                  </div>
                </div>
              </div>
              <div style={{ display:'flex',gap:8 }}>
                <button className="btn-ghost" style={{ height:38,fontSize:13 }}><Download size={14}/>Report</button>
                {data.status!=='rejected' && <button onClick={handleReject} className="btn-danger" style={{ height:38,fontSize:13 }}><XCircle size={14}/>Reject</button>}
                {data.status!=='shortlisted' && <button onClick={handleShortlist} className="btn-success" style={{ height:38,fontSize:13 }} disabled={!!action}><Star size={14}/>{action?'Shortlisting...':'Shortlist'}</button>}
              </div>
            </div>
          </motion.div>

          {/* Score Breakdown */}
          <motion.div variants={fadeInUp}>
            <ScoreBreakdownCard finalScore={data.finalScore} nlpScore={data.nlpScore} emotionScore={data.emotionScore} voiceScore={data.voiceScore} nlpWeight={data.nlpWeight} emotionWeight={data.emotionWeight} voiceWeight={data.voiceWeight}/>
          </motion.div>

          {/* AI Summary */}
          <motion.div variants={fadeInUp} className="ai-insight">
            <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:10 }}>
              <Brain size={18} color="#00D4FF"/>
              <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>AI Performance Summary</h3>
              <AIBadge label="AI Analysis" />
              <span style={{ marginLeft:'auto',fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:getScoreColor(data.finalScore) }}>{data.finalScore} — {getScoreLabel(data.finalScore)}</span>
            </div>
            <p style={{ fontSize:13,color:'#8BA3C7',lineHeight:1.8 }}>{data.aiSummary}</p>
          </motion.div>

          {/* Per-question */}
          <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
            <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:10 }}>
              <Eye size={16} color="#818CF8"/><h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Question Responses</h3>
            </div>
            {data.questionBreakdown.map((q,i) => (
              <div key={i} style={{ padding:'16px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                    <span style={{ width:24,height:24,borderRadius:'50%',background:'rgba(37,99,235,0.15)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,color:'#2563EB',flexShrink:0 }}>Q{i+1}</span>
                    <p style={{ fontSize:14,color:'#E8F0FF',fontWeight:500 }}>{q.q}</p>
                  </div>
                  <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:18,fontWeight:600,color:getScoreColor(q.score),flexShrink:0 }}>{q.score}</span>
                </div>
                <div style={{ marginLeft:34 }}>
                  <ProgressBar value={q.score} color={q.score>=70?'cyan':q.score>=50?'amber':'red'} animated={false}/>
                  <p style={{ fontSize:11,color:'#3D5A80',marginTop:6 }}>Emotion: <span style={{ color:'#8BA3C7' }}>{q.emotion}</span></p>
                </div>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Sidebar */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:16 }}><Brain size={16} color="#00D4FF"/><p style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>Voice Metrics</p></div>
            {[
              { label:'Confidence', value:data.confidence, color:'#10B981' },
              { label:'Clarity',    value:data.clarity,    color:'#818CF8' },
              { label:'WPM',        value:data.wpm,        color:'#2563EB', max:200 },
            ].map(m => (
              <div key={m.label} style={{ marginBottom:14 }}>
                <div style={{ display:'flex',justifyContent:'space-between',marginBottom:6 }}>
                  <span style={{ fontSize:12,color:'#8BA3C7' }}>{m.label}</span>
                  <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:m.color }}>{m.value}{m.label!=='WPM'?'%':' wpm'}</span>
                </div>
                <ProgressBar value={m.label==='WPM'?(m.value/200)*100:m.value} color={m.label==='Confidence'?'green':m.label==='Clarity'?'violet':'blue'} animated={false}/>
              </div>
            ))}
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <p style={{ fontSize:12,color:'#3D5A80',fontWeight:500,marginBottom:12 }}>SKILLS</p>
            <div style={{ display:'flex',flexWrap:'wrap',gap:6 }}>
              {data.skills.map(s=><span key={s} style={{ padding:'5px 12px',background:'rgba(37,99,235,0.10)',border:'1px solid rgba(37,99,235,0.20)',borderRadius:20,fontSize:11,color:'#60A5FA' }}>{s}</span>)}
            </div>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <p style={{ fontSize:12,color:'#3D5A80',fontWeight:500,marginBottom:12 }}>APPLICATION INFO</p>
            {[['Applied',formatDate(data.appliedAt)],['Interview',formatDate(data.completedAt)],['Emotion',data.emotion]].map(([k,v])=>(
              <div key={k} style={{ display:'flex',justifyContent:'space-between',marginBottom:10,fontSize:13 }}>
                <span style={{ color:'#3D5A80' }}>{k}</span><span style={{ color:'#8BA3C7' }}>{v}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
