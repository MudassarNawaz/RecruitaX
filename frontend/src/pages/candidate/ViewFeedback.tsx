// src/pages/candidate/ViewFeedback.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Download, Brain, Mic, Eye, MessageSquare, TrendingUp } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { ScoreBreakdownCard } from '../../components/ui/ScoreBreakdownCard';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';

interface QuestionFeedback {
  q: string;
  score: number;
  emotion: string;
  transcript: string;
}

interface FeedbackData {
  interviewId: string;
  jobTitle: string;
  company: string;
  completedAt: string;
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
  questionBreakdown: QuestionFeedback[];
}

const MOCK_DATA: Record<string, FeedbackData> = {
  'i1': {
    interviewId:'i1', jobTitle:'Senior React Developer', company:'NexaTech Solutions',
    completedAt: new Date(Date.now()-86400000).toISOString(),
    finalScore:84, nlpScore:88, emotionScore:76, voiceScore:80,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:82, emotion:'Confident', wpm:143, clarity:79,
    aiSummary:`The candidate demonstrated strong technical knowledge with clear articulation of React concepts. Responses were well-structured with good use of examples. Communication confidence was above average. Voice modulation was steady with minor hesitations on advanced questions. Overall a strong candidate showing clear domain expertise.`,
    questionBreakdown: [
      { q:'Describe your experience with React hooks.', score:90, emotion:'Confident', transcript:'I have extensive experience with React hooks...' },
      { q:'How do you handle state management at scale?', score:82, emotion:'Neutral', transcript:'For large applications, I prefer using Zustand...' },
      { q:'Explain your approach to performance optimization.', score:88, emotion:'Confident', transcript:'Performance is about measuring first...' },
      { q:'What testing strategies do you use?', score:75, emotion:'Slightly Nervous', transcript:'I rely heavily on Jest and React Testing Library...' },
      { q:'How do you stay up-to-date with React changes?', score:84, emotion:'Confident', transcript:'I follow the official React blog and...' },
    ],
  },
  'i3': {
    interviewId:'i3', jobTitle:'Node.js Backend Dev', company:'Apex Labs',
    completedAt: new Date(Date.now()-5*86400000+3600000).toISOString(),
    finalScore:71, nlpScore:75, emotionScore:68, voiceScore:70,
    nlpWeight:50, emotionWeight:25, voiceWeight:25,
    confidence:65, emotion:'Neutral', wpm:130, clarity:72,
    aiSummary:`The candidate showed a good understanding of Node.js concepts, but struggled slightly with advanced system design questions. Some hesitations were noticed during explanations of asynchronous patterns. Overall a solid candidate with room for growth.`,
    questionBreakdown: [
      { q:'Explain the Event Loop in Node.js.', score:78, emotion:'Confident', transcript:'The event loop is what allows Node.js to perform non-blocking...' },
      { q:'How do you handle error management in Express?', score:75, emotion:'Neutral', transcript:'I usually create a global error handling middleware...' },
      { q:'Describe how you scale a Node application.', score:65, emotion:'Slightly Nervous', transcript:'You can use the cluster module or run multiple instances...' },
      { q:'What are streams and when do you use them?', score:68, emotion:'Neutral', transcript:'Streams let you read or write data continuously...' },
      { q:'How do you secure a REST API?', score:72, emotion:'Neutral', transcript:'Using JWT, rate limiting, and helmet for HTTP headers...' },
      { q:'Explain microservices architecture.', score:68, emotion:'Slightly Nervous', transcript:'Microservices is breaking an app into smaller independent services...' },
    ],
  }
};

export default function ViewFeedback() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  const [data, setData] = useState<FeedbackData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch from API when backend ready; fall back to mock
    setTimeout(() => { 
      setData(MOCK_DATA[id || 'i1'] || MOCK_DATA['i1']); 
      setLoading(false); 
    }, 500);
  }, [id]);

  if (loading) return <div style={{ display:'flex',flexDirection:'column',gap:16 }}><LoadingSkeleton variant="card" height={200}/><LoadingSkeleton variant="card" height={300}/></div>;
  if (!data) return null;

  const metrics = [
    { label:'Words/Min',    value:data.wpm,        unit:'WPM',  icon:Mic,          color:'#2563EB' },
    { label:'Clarity',      value:data.clarity,     unit:'%',    icon:MessageSquare,color:'#818CF8' },
    { label:'Confidence',   value:data.confidence,  unit:'%',    icon:TrendingUp,   color:'#10B981' },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Back */}
      <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
        <button onClick={()=>navigate('/candidate/interviews')} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'#8BA3C7',fontSize:14,cursor:'pointer',padding:0 }}>
          <ArrowLeft size={16}/> Back to Interviews
        </button>
      </motion.div>

      {/* Header */}
      <motion.div variants={fadeInUp} className="card" style={{ display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:16,marginBottom:20 }}>
        <div style={{ display:'flex',alignItems:'center',gap:14 }}>
          <CompanyLogo name={data.company} size={48}/>
          <div>
            <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
              <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:20,fontWeight:700,color:'#E8F0FF' }}>{data.jobTitle}</h1>
              <AIBadge label="AI Scored"/>
            </div>
            <p style={{ fontSize:13,color:'#8BA3C7' }}>{data.company}</p>
          </div>
        </div>
        <button className="btn-ghost" style={{ height:38,fontSize:13 }}><Download size={15}/>Export PDF</button>
      </motion.div>

      {/* Score Breakdown */}
      <motion.div variants={fadeInUp} style={{ marginBottom:20 }}>
        <ScoreBreakdownCard
          finalScore={data.finalScore} nlpScore={data.nlpScore}
          emotionScore={data.emotionScore} voiceScore={data.voiceScore}
          nlpWeight={data.nlpWeight} emotionWeight={data.emotionWeight} voiceWeight={data.voiceWeight}
        />
      </motion.div>

      {/* Metric cards */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16,marginBottom:20 }}>
        {metrics.map(m => (
          <div key={m.label} className="card" style={{ textAlign:'center',padding:'20px 16px' }}>
            <div style={{ width:40,height:40,borderRadius:10,background:`${m.color}15`,display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 12px' }}>
              <m.icon size={18} color={m.color}/>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:28,fontWeight:600,color:m.color,lineHeight:1,marginBottom:4 }}>{m.value}<span style={{ fontSize:16,color:'#3D5A80' }}>{m.unit}</span></p>
            <p className="kpi-label" style={{ marginBottom:0 }}>{m.label}</p>
          </div>
        ))}
      </motion.div>

      {/* AI Summary */}
      <motion.div variants={fadeInUp} style={{ marginBottom:20 }}>
        <div className="ai-insight">
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:10 }}>
            <Brain size={18} color="#00D4FF"/>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>AI Performance Summary</h3>
            <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:getScoreColor(data.finalScore),marginLeft:'auto' }}>{data.finalScore} — {getScoreLabel(data.finalScore)}</span>
          </div>
          <p style={{ fontSize:13,color:'#8BA3C7',lineHeight:1.8 }}>{data.aiSummary}</p>
        </div>
      </motion.div>

      {/* Per-question breakdown */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:10 }}>
          <Eye size={17} color="#818CF8"/>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Question-by-Question Breakdown</h3>
        </div>
        {data.questionBreakdown.map((q,i) => (
          <div key={i} style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10 }}>
              <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                <span style={{ width:24,height:24,borderRadius:'50%',background:'rgba(37,99,235,0.15)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,color:'#2563EB',flexShrink:0 }}>Q{i+1}</span>
                <p style={{ fontSize:14,color:'#E8F0FF',fontWeight:500 }}>{q.q}</p>
              </div>
              <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:18,fontWeight:600,color:getScoreColor(q.score),flexShrink:0 }}>{q.score}</span>
            </div>
            <div style={{ marginLeft:34 }}>
              <ProgressBar value={q.score} color={q.score>=70?'cyan':q.score>=50?'amber':'red'} animated={false}/>
              <div style={{ display:'flex',gap:16,marginTop:8 }}>
                <span style={{ fontSize:11,color:'#3D5A80' }}>Emotion: <span style={{ color:'#8BA3C7' }}>{q.emotion}</span></span>
                <span style={{ fontSize:11,color:'#3D5A80' }}>Score: <span style={{ color:getScoreColor(q.score),fontFamily:'"JetBrains Mono",monospace',fontWeight:600 }}>{q.score}/100</span></span>
              </div>
            </div>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}
