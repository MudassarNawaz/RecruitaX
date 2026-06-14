// src/pages/candidate/PracticeInterview.tsx
// Practice mode: violet theme, no API uploads, no proctoring
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Video, VideoOff, Mic, MicOff, Volume2, RefreshCw, CheckCircle, Zap, ArrowLeft, X } from 'lucide-react';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { Badge } from '../../components/ui/Badge';
import { formatDuration } from '../../utils/formatters';

const PRACTICE_QUESTIONS = [
  { id:'p1', text:'Tell me about yourself and your professional background.' },
  { id:'p2', text:'What is your greatest professional achievement so far?' },
  { id:'p3', text:'Describe a time you overcame a significant challenge at work.' },
  { id:'p4', text:'Where do you see yourself in five years?' },
  { id:'p5', text:'Why are you interested in this position?' },
];

type Phase = 'setup'|'active'|'done';

export default function PracticeInterview() {
  const navigate = useNavigate();
  const videoRef  = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream|null>(null);

  const [phase, setPhase]           = useState<Phase>('setup');
  const [qIdx, setQIdx]             = useState(0);
  const [timeLeft, setTimeLeft]     = useState(60);
  const [micOn, setMicOn]           = useState(true);
  const [camOn, setCamOn]           = useState(true);
  const [completed, setCompleted]   = useState<boolean[]>(Array(PRACTICE_QUESTIONS.length).fill(false));

  const questions = PRACTICE_QUESTIONS;
  const currentQ  = questions[qIdx];

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video:true, audio:true });
      streamRef.current = stream;
      setPhase('active');
    } catch {
      // Allow practice without camera
      setPhase('active');
    }
  };

  useEffect(() => {
    if (phase === 'active' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.muted = true;
    }
  }, [phase]);

  useEffect(() => {
    if (phase!=='active') return;
    setTimeLeft(60);
    const t = setInterval(()=>setTimeLeft(p=>{if(p<=1){clearInterval(t);handleNext();return 0;}return p-1;}),1000);
    return ()=>clearInterval(t);
  }, [phase,qIdx]);

  useEffect(() => {
    if (phase!=='active') return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(currentQ.text);
      u.rate = 0.9; window.speechSynthesis.speak(u);
    }
  }, [phase,qIdx]);

  const handleNext = () => {
    setCompleted(c=>{const n=[...c];n[qIdx]=true;return n;});
    if (qIdx+1>=questions.length) {
      streamRef.current?.getTracks().forEach(t=>t.stop());
      window.speechSynthesis?.cancel();
      setPhase('done');
    } else {
      setQIdx(qIdx+1);
    }
  };

  const reset = () => {
    setQIdx(0); setCompleted(Array(questions.length).fill(false)); setPhase('active');
  };

  const timerColor = timeLeft>20?'#818CF8':timeLeft>10?'#F59E0B':'#EF4444';

  if (phase==='setup') return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',alignItems:'center',justifyContent:'center',padding:24 }}>
      <motion.div initial={{ opacity:0,y:20 }} animate={{ opacity:1,y:0 }} style={{ textAlign:'center',maxWidth:480 }}>
        <div style={{ width:80,height:80,borderRadius:'50%',background:'rgba(129,140,248,0.10)',border:'1px solid rgba(129,140,248,0.25)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 24px' }}>
          <Zap size={36} color="#818CF8"/>
        </div>
        <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:28,fontWeight:700,color:'#E8F0FF',marginBottom:12 }}>Practice Interview</h1>
        <p style={{ color:'#8BA3C7',fontSize:15,lineHeight:1.7,marginBottom:28 }}>
          Sharpen your interview skills with {questions.length} practice questions. No data is stored — this is for practice only.
        </p>
        <div style={{ background:'rgba(129,140,248,0.06)',border:'1px solid rgba(129,140,248,0.15)',borderLeft:'3px solid #818CF8',borderRadius:12,padding:'14px 18px',marginBottom:28,textAlign:'left' }}>
          <p style={{ fontSize:13,color:'#8BA3C7' }}>Each question gives you <strong style={{ color:'#E8F0FF' }}>60 seconds</strong>. Practice speaking clearly, maintaining eye contact, and staying confident.</p>
        </div>
        <button onClick={startCamera} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center',background:'linear-gradient(135deg,#4C1D95,#818CF8)', marginBottom: 16 }}>
          <Video size={18}/> Start Practice
        </button>
        <button onClick={()=>navigate('/candidate/dashboard')} style={{ width:'100%', background:'transparent', border:'1px solid rgba(255,255,255,0.08)', color:'#8BA3C7', height: 44, borderRadius: 10, display:'flex', alignItems:'center', justifyContent:'center', gap: 8, cursor:'pointer', fontSize: 14, fontWeight: 500 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = '#E8F0FF'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#8BA3C7'; }}>
          <ArrowLeft size={16} /> Back to Dashboard
        </button>
      </motion.div>
    </div>
  );

  if (phase==='done') return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',alignItems:'center',justifyContent:'center',padding:24 }}>
      <motion.div initial={{ opacity:0,scale:0.9 }} animate={{ opacity:1,scale:1 }} style={{ textAlign:'center',maxWidth:420 }}>
        <CheckCircle size={64} color="#818CF8" style={{ marginBottom:16 }}/>
        <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:28,fontWeight:700,color:'#E8F0FF',marginBottom:12 }}>Practice Complete! 🎉</h1>
        <p style={{ color:'#8BA3C7',fontSize:15,lineHeight:1.7,marginBottom:28 }}>You completed all {questions.length} practice questions. Keep practicing to improve your interview confidence!</p>
        <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
          <button onClick={reset} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center',background:'linear-gradient(135deg,#4C1D95,#818CF8)' }}>
            <RefreshCw size={16}/> Practice Again
          </button>
          <button onClick={()=>navigate('/candidate/jobs')} className="btn-ghost" style={{ width:'100%',justifyContent:'center',height:48 }}>
            Browse Real Jobs
          </button>
        </div>
      </motion.div>
    </div>
  );

  return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',flexDirection:'column' }}>
      {/* Header */}
      <div style={{ height:56,background:'rgba(3,11,24,0.95)',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 24px',flexShrink:0 }}>
        <div style={{ display:'flex',alignItems:'center',gap:10 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width:28,height:28,borderRadius:6 }}/>
          <span style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:700,color:'#E8F0FF' }}>Practice Mode</span>
        </div>
        <div style={{ display:'flex',alignItems:'center',gap:12 }}>
          <Badge variant="practice"><Zap size={11}/> Practice</Badge>
          <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,color:'#8BA3C7' }}>Q{qIdx+1}/{questions.length}</span>
          <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.1)' }} />
          <button onClick={() => { if(window.confirm('Leave practice? Your progress will be lost.')) navigate('/candidate/dashboard') }} style={{ background:'transparent', border:'none', color:'#EF4444', cursor:'pointer', display:'flex', alignItems:'center', gap:6, fontSize:13, fontWeight:500, padding:'6px 10px', borderRadius:6 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}>
            <X size={16} /> Leave
          </button>
        </div>
      </div>

      {/* Content */}
      <div style={{ flex:1,display:'grid',gridTemplateColumns:'1fr 300px',overflow:'hidden' }}>
        <div style={{ display:'flex',flexDirection:'column',padding:24,gap:16 }}>
          {/* Camera */}
          <div style={{ position:'relative',flex:1,background:'#070F1E',borderRadius:16,border:'1px solid rgba(129,140,248,0.15)',overflow:'hidden',maxHeight:340 }}>
            <video ref={videoRef} autoPlay playsInline style={{ width:'100%',height:'100%',objectFit:'cover' }}/>
            {!camOn && <div style={{ position:'absolute',inset:0,background:'rgba(7,15,30,0.9)',display:'flex',alignItems:'center',justifyContent:'center' }}><VideoOff size={36} color="#3D5A80"/></div>}
          </div>

          {/* Question */}
          <AnimatePresence mode="wait">
            <motion.div key={qIdx} initial={{ opacity:0,y:10 }} animate={{ opacity:1,y:0 }} exit={{ opacity:0,y:-10 }}
              style={{ background:'rgba(129,140,248,0.04)',border:'1px solid rgba(129,140,248,0.15)',borderLeft:'3px solid #818CF8',borderRadius:14,padding:'20px 24px' }}
            >
              <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:12 }}>
                <span style={{ padding:'3px 10px',background:'rgba(129,140,248,0.15)',border:'1px solid rgba(129,140,248,0.30)',borderRadius:20,fontSize:11,color:'#818CF8',fontWeight:600 }}>Q{qIdx+1}</span>
                <button onClick={()=>{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(currentQ.text);u.rate=0.9;window.speechSynthesis.speak(u);}} style={{ marginLeft:'auto',background:'none',border:'none',color:'#3D5A80',cursor:'pointer',display:'flex',alignItems:'center',gap:4,fontSize:12 }}>
                  <Volume2 size={13}/>Re-read
                </button>
              </div>
              <p style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',lineHeight:1.6 }}>{currentQ.text}</p>
            </motion.div>
          </AnimatePresence>

          {/* Controls */}
          <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between' }}>
            <div style={{ display:'flex',gap:10 }}>
              <button onClick={()=>{streamRef.current?.getAudioTracks().forEach(t=>{t.enabled=!micOn;});setMicOn(!micOn);}} className={micOn?'btn-icon':'btn-danger'} style={{ width:42,height:42,borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center' }}>
                {micOn?<Mic size={17} color="#E8F0FF" />:<MicOff size={17} color="#E8F0FF" />}
              </button>
              <button onClick={()=>{streamRef.current?.getVideoTracks().forEach(t=>{t.enabled=!camOn;});setCamOn(!camOn);}} className={camOn?'btn-icon':'btn-danger'} style={{ width:42,height:42,borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center' }}>
                {camOn?<Video size={17} color="#E8F0FF" />:<VideoOff size={17} color="#E8F0FF" />}
              </button>
            </div>
            <button onClick={handleNext} style={{ height:44,padding:'0 24px',borderRadius:10,border:'none',cursor:'pointer',fontSize:14,fontWeight:500,display:'inline-flex',alignItems:'center',gap:8,background:'linear-gradient(135deg,#4C1D95,#818CF8)',color:'#fff' }}>
              {qIdx+1<questions.length?'Next Question →':'Finish Practice ✓'}
            </button>
          </div>
        </div>

        {/* Right */}
        <div style={{ background:'#070F1E',borderLeft:'1px solid rgba(255,255,255,0.04)',padding:20,display:'flex',flexDirection:'column',gap:16 }}>
          <div style={{ textAlign:'center',padding:'16px 0' }}>
            <CountdownTimer total={60} remaining={timeLeft} size={130} color={timerColor}/>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:26,fontWeight:600,color:timerColor,marginTop:8 }}>{formatDuration(timeLeft)}</p>
          </div>
          <div>
            <p style={{ fontSize:11,color:'#3D5A80',fontWeight:500,letterSpacing:'0.5px',marginBottom:10 }}>QUESTIONS</p>
            {questions.map((q,i) => (
              <div key={q.id} style={{ display:'flex',alignItems:'center',gap:8,marginBottom:8 }}>
                <div style={{ width:22,height:22,borderRadius:'50%',flexShrink:0,background:completed[i]?'rgba(129,140,248,0.15)':i===qIdx?'rgba(129,140,248,0.15)':'rgba(255,255,255,0.03)',border:`1px solid ${completed[i]?'rgba(129,140,248,0.40)':i===qIdx?'rgba(129,140,248,0.40)':'rgba(255,255,255,0.06)'}`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:10,fontWeight:600,color:i===qIdx?'#818CF8':'#3D5A80' }}>
                  {completed[i]?'✓':i+1}
                </div>
                <p style={{ fontSize:11,color:i===qIdx?'#E8F0FF':'#3D5A80',flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{q.text.slice(0,40)}...</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop:'auto',padding:12,background:'rgba(129,140,248,0.05)',border:'1px solid rgba(129,140,248,0.10)',borderRadius:8 }}>
            <p style={{ fontSize:11,color:'#3D5A80',lineHeight:1.6 }}>Practice mode — no data stored, no AI scoring. For real AI evaluation, apply to a job.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
