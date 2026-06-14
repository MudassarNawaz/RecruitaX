// src/pages/candidate/LiveInterview.tsx
// ★ NO Layout wrapper — full-screen interview room
import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Video, VideoOff, Volume2, CheckCircle, Send, ArrowLeft, X } from 'lucide-react';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { RecordingIndicator } from '../../components/shared/RecordingIndicator';
import { AIBadge } from '../../components/shared/AIBadge';
import { responsesApi } from '../../api/interviews.api';

import { formatDuration } from '../../utils/formatters';
import toast from 'react-hot-toast';

const MOCK_QUESTIONS = [
  { id:'q1', text:'Describe your experience with React hooks and state management.' },
  { id:'q2', text:'How do you approach code reviews and ensure code quality?' },
  { id:'q3', text:'Tell me about a challenging project you led and how you overcame obstacles.' },
  { id:'q4', text:'How do you stay current with new technologies and best practices?' },
  { id:'q5', text:'Describe your ideal work environment and team culture.' },
];

type Phase = 'permission'|'countdown'|'active'|'submitting'|'done';

export default function LiveInterview() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  // useInterviewStore state removed as resetInterview was unused

  const videoRef      = useRef<HTMLVideoElement>(null);
  const mediaRef      = useRef<MediaRecorder|null>(null);
  const chunksRef     = useRef<Blob[]>([]);
  const streamRef     = useRef<MediaStream|null>(null);

  const [phase, setPhase]             = useState<Phase>('permission');
  const [countdownNumber, setCountdownNumber] = useState(3);
  const [qIdx, setQIdx]               = useState(0);
  const [timeLeft, setTimeLeft]       = useState(120);
  const [micEnabled, setMicEnabled]   = useState(true);
  const [camEnabled, setCamEnabled]   = useState(true);
  const [submittingQ, setSubmittingQ] = useState(false);
  const [completed, setCompleted]     = useState<boolean[]>(Array(MOCK_QUESTIONS.length).fill(false));

  const questions = MOCK_QUESTIONS;
  const currentQ  = questions[qIdx];
  const totalQ    = questions.length;

  // Prevent back navigation during interview
  useEffect(() => {
    const handlePopState = () => { window.history.pushState(null,'',window.location.href); };
    window.history.pushState(null,'',window.location.href);
    window.addEventListener('popstate', handlePopState);
    window.onbeforeunload = () => 'Leave interview? Progress will be lost.';
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.onbeforeunload = null;
    };
  }, []);

  // Camera permission
  const requestPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video:true, audio:true });
      streamRef.current = stream;
      setPhase('countdown');
      setCountdownNumber(3);
    } catch {
      toast.error('Camera/microphone access required for interview.');
    }
  };

  const startRecording = useCallback(() => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    try {
      const mr = new MediaRecorder(streamRef.current, { mimeType:'video/webm;codecs=vp9' });
      mr.ondataavailable = e => { if (e.data.size>0) chunksRef.current.push(e.data); };
      mr.start(250);
      mediaRef.current = mr;
    } catch {
      const mr = new MediaRecorder(streamRef.current);
      mr.ondataavailable = e => { if (e.data.size>0) chunksRef.current.push(e.data); };
      mr.start(250);
      mediaRef.current = mr;
    }
  }, []);

  const stopRecording = useCallback((): Promise<Blob> => {
    return new Promise(resolve => {
      const mr = mediaRef.current;
      if (!mr || mr.state==='inactive') { resolve(new Blob()); return; }
      mr.onstop = () => resolve(new Blob(chunksRef.current, { type:'video/webm' }));
      mr.stop();
    });
  }, []);

  // Attach stream to video element when active
  useEffect(() => {
    if (phase === 'active' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.muted = true;
    }
  }, [phase]);

  // Handle countdown
  useEffect(() => {
    if (phase === 'countdown') {
      if (countdownNumber > 0) {
        const timer = setTimeout(() => setCountdownNumber(n => n - 1), 1000);
        return () => clearTimeout(timer);
      } else {
        setPhase('active');
        startRecording();
      }
    }
  }, [phase, countdownNumber, startRecording]);

  // Countdown timer
  useEffect(() => {
    if (phase!=='active') return;
    setTimeLeft(120);
    const t = setInterval(() => {
      setTimeLeft(prev => {
        if (prev<=1) { clearInterval(t); handleSubmitAnswer(); return 0; }
        return prev-1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, qIdx]);

  // TTS auto-play
  useEffect(() => {
    if (phase!=='active' || !currentQ) return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(currentQ.text);
      utt.rate = 0.9; utt.pitch = 1;
      window.speechSynthesis.speak(utt);
    }
  }, [phase, qIdx]);

  const handleSubmitAnswer = useCallback(async () => {
    setSubmittingQ(true);
    const blob = await stopRecording();

    // Upload response
    try {
      const formData = new FormData();
      formData.append('video', blob, `q${qIdx+1}.webm`);
      formData.append('questionId', currentQ.id);
      formData.append('interviewId', id!);
      await responsesApi.submit(id!, currentQ.id, blob);
    } catch {
      // Continue even if upload fails in dev
    }

    setCompleted(c => { const n=[...c]; n[qIdx]=true; return n; });

    if (qIdx+1 >= totalQ) {
      // Interview done
      streamRef.current?.getTracks().forEach(t=>t.stop());
      window.speechSynthesis?.cancel();
      setPhase('done');
      setTimeout(() => navigate(`/candidate/interview/${id}/complete`), 1500);
    } else {
      setQIdx(qIdx+1);
      chunksRef.current = [];
      startRecording();
    }
    setSubmittingQ(false);
  }, [qIdx, totalQ, currentQ, stopRecording, startRecording, id, navigate]);

  const toggleMic = () => {
    streamRef.current?.getAudioTracks().forEach(t=>{ t.enabled=!micEnabled; });
    setMicEnabled(!micEnabled);
  };

  const toggleCam = () => {
    streamRef.current?.getVideoTracks().forEach(t=>{ t.enabled=!camEnabled; });
    setCamEnabled(!camEnabled);
  };

  const timerColor = timeLeft>30?'#00D4FF':timeLeft>10?'#F59E0B':'#EF4444';

  // ─── Permission Screen ───────────────────────────────────────────────────
  if (phase==='permission') return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',alignItems:'center',justifyContent:'center',padding:24 }}>
      <motion.div initial={{ opacity:0,y:20 }} animate={{ opacity:1,y:0 }} style={{ textAlign:'center',maxWidth:500 }}>
        <div style={{ display:'flex',alignItems:'center',justifyContent:'center',gap:10,marginBottom:40 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width:36,height:36,borderRadius:8 }}/>
          <span style={{ fontFamily:'"Sora",sans-serif',fontSize:20,fontWeight:700,color:'#E8F0FF' }}>Recruita<span style={{ color:'#00D4FF' }}>X</span></span>
        </div>
        <div style={{ width:80,height:80,borderRadius:'50%',background:'rgba(0,212,255,0.10)',border:'1px solid rgba(0,212,255,0.25)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 24px' }}>
          <Video size={36} color="#00D4FF"/>
        </div>
        <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:28,fontWeight:700,color:'#E8F0FF',marginBottom:12 }}>Ready to Interview?</h1>
        <p style={{ color:'#8BA3C7',fontSize:15,lineHeight:1.7,marginBottom:8 }}>This interview has <strong style={{ color:'#E8F0FF' }}>{totalQ} questions</strong>, 2 minutes each.</p>
        <p style={{ color:'#3D5A80',fontSize:13,marginBottom:32 }}>Camera and microphone access are required. Make sure you're in a quiet environment.</p>
        <div className="ai-insight" style={{ marginBottom:28,textAlign:'left' }}>
          <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:8 }}><AIBadge label="AI Proctored"/></div>
          <p style={{ fontSize:13,color:'#8BA3C7' }}>Your responses will be analyzed for NLP (language), Emotion (facial), and Voice (speech) signals. Ensure good lighting and speak clearly.</p>
        </div>
        <button onClick={requestPermissions} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center', marginBottom: 16 }}>
          Allow Camera & Start Interview
        </button>
        <button onClick={() => navigate('/candidate/interviews')} style={{ width:'100%', background:'transparent', border:'1px solid rgba(255,255,255,0.08)', color:'#8BA3C7', height: 44, borderRadius: 10, display:'flex', alignItems:'center', justifyContent:'center', gap: 8, cursor:'pointer', fontSize: 14, fontWeight: 500 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = '#E8F0FF'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#8BA3C7'; }}>
          <ArrowLeft size={16} /> Back to Interviews
        </button>
      </motion.div>
    </div>
  );

  // ─── Countdown ───────────────────────────────────────────────────────────
  if (phase==='countdown') return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',alignItems:'center',justifyContent:'center' }}>
      <AnimatePresence mode="wait">
        <motion.div key={countdownNumber} initial={{ opacity:0,scale:0.8 }} animate={{ opacity:1,scale:1 }} exit={{ opacity:0,scale:1.2 }} transition={{ duration: 0.3 }} style={{ textAlign:'center' }}>
          <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:100,fontWeight:600,color:'#00D4FF',lineHeight:1 }}>{countdownNumber}</p>
          <p style={{ color:'#8BA3C7',fontSize:18 }}>Interview starting...</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );

  // ─── Done Screen ─────────────────────────────────────────────────────────
  if (phase==='done') return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',alignItems:'center',justifyContent:'center' }}>
      <motion.div initial={{ opacity:0,scale:0.9 }} animate={{ opacity:1,scale:1 }} style={{ textAlign:'center' }}>
        <CheckCircle size={64} color="#10B981" style={{ marginBottom:16 }}/>
        <p style={{ fontFamily:'"Sora",sans-serif',fontSize:24,fontWeight:700,color:'#E8F0FF',marginBottom:8 }}>Interview Complete!</p>
        <p style={{ color:'#8BA3C7' }}>Redirecting to results...</p>
      </motion.div>
    </div>
  );

  // ─── Active Interview Room ────────────────────────────────────────────────
  return (
    <div style={{ minHeight:'100vh',background:'#030B18',display:'flex',flexDirection:'column' }}>
      {/* Top Bar */}
      <div style={{ height:60,background:'rgba(3,11,24,0.95)',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 24px',flexShrink:0 }}>
        <div style={{ display:'flex',alignItems:'center',gap:12 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width:30,height:30,borderRadius:6 }}/>
          <span style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:700,color:'#E8F0FF' }}>Recruita<span style={{ color:'#00D4FF' }}>X</span></span>
          <span style={{ color:'#3D5A80',fontSize:13 }}>· AI Interview Session</span>
        </div>
        <div style={{ display:'flex',alignItems:'center',gap:16 }}>
          <AIBadge label="AI Proctored"/>
          <RecordingIndicator/>
          <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,color:'#8BA3C7' }}>Q{qIdx+1}/{totalQ}</span>
          <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.1)' }} />
          <button onClick={() => { if(window.confirm('Leave interview? Your progress will be lost.')) navigate('/candidate/interviews') }} style={{ background:'transparent', border:'none', color:'#EF4444', cursor:'pointer', display:'flex', alignItems:'center', gap:6, fontSize:13, fontWeight:500, padding:'6px 10px', borderRadius:6 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}>
            <X size={16} /> Leave
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ flex:1,display:'grid',gridTemplateColumns:'1fr 320px',overflow:'hidden' }}>
        {/* Camera + Question */}
        <div style={{ display:'flex',flexDirection:'column',padding:24,gap:16 }}>
          {/* Camera Feed */}
          <div style={{ position:'relative',flex:1,background:'#070F1E',borderRadius:16,border:'1px solid rgba(255,255,255,0.06)',overflow:'hidden',maxHeight:360 }}>
            <video ref={videoRef} autoPlay playsInline style={{ width:'100%',height:'100%',objectFit:'cover' }}/>
            {/* Face detection brackets */}
            {[['top:16px','left:16px'],['top:16px','right:16px'],['bottom:16px','left:16px'],['bottom:16px','right:16px']].map((pos,i)=>(
              <div key={i} style={{ position:'absolute',...Object.fromEntries(pos.map((v,j)=>[j===0?'top':j===1?'left':'right',v])),width:24,height:24,border:`2px solid rgba(0,212,255,0.5)`,borderRadius:2,
                ...(i===0?{borderRight:'none',borderBottom:'none'}:i===1?{borderLeft:'none',borderBottom:'none'}:i===2?{borderRight:'none',borderTop:'none'}:{borderLeft:'none',borderTop:'none'})
              }}/>
            ))}
            {!camEnabled && <div style={{ position:'absolute',inset:0,background:'rgba(7,15,30,0.90)',display:'flex',alignItems:'center',justifyContent:'center' }}><VideoOff size={40} color="#3D5A80"/></div>}
            <div style={{ position:'absolute',top:12,right:12 }}><RecordingIndicator/></div>
          </div>

          {/* Question Card */}
          <AnimatePresence mode="wait">
            <motion.div key={qIdx} initial={{ opacity:0,y:10 }} animate={{ opacity:1,y:0 }} exit={{ opacity:0,y:-10 }}
              style={{ background:'rgba(13,22,38,0.95)',border:'1px solid rgba(0,212,255,0.15)',borderLeft:'3px solid #00D4FF',borderRadius:14,padding:'20px 24px' }}
            >
              <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:12 }}>
                <span style={{ padding:'3px 10px',background:'rgba(27,79,216,0.15)',border:'1px solid rgba(27,79,216,0.30)',borderRadius:20,fontSize:11,color:'#2563EB',fontWeight:600 }}>Q{qIdx+1}</span>
                <AIBadge label="AI Question"/>
                <button onClick={()=>{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(currentQ.text);u.rate=0.9;window.speechSynthesis.speak(u);}} style={{ marginLeft:'auto',background:'none',border:'none',color:'#3D5A80',cursor:'pointer',display:'flex',alignItems:'center',gap:4,fontSize:12 }}>
                  <Volume2 size={14}/>Re-read
                </button>
              </div>
              <p style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',lineHeight:1.6 }}>{currentQ.text}</p>
            </motion.div>
          </AnimatePresence>

          {/* Controls */}
          <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between' }}>
            <div style={{ display:'flex',gap:10 }}>
              <button onClick={toggleMic} className={micEnabled?'btn-icon':'btn-danger'} style={{ width:44,height:44,borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center' }}>
                {micEnabled?<Mic size={18} color="#E8F0FF" />:<MicOff size={18} color="#E8F0FF" />}
              </button>
              <button onClick={toggleCam} className={camEnabled?'btn-icon':'btn-danger'} style={{ width:44,height:44,borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center' }}>
                {camEnabled?<Video size={18} color="#E8F0FF" />:<VideoOff size={18} color="#E8F0FF" />}
              </button>
            </div>
            <button onClick={handleSubmitAnswer} className="btn-primary" style={{ height:46,fontSize:14 }} disabled={submittingQ}>
              {submittingQ?'Submitting...':<><Send size={16}/>{qIdx+1<totalQ?'Submit & Next':'Submit Final Answer'}</>}
            </button>
          </div>
        </div>

        {/* Right Panel */}
        <div style={{ background:'#070F1E',borderLeft:'1px solid rgba(255,255,255,0.04)',display:'flex',flexDirection:'column',padding:20,gap:16 }}>
          {/* Timer */}
          <div style={{ textAlign:'center',padding:'20px 0' }}>
            <CountdownTimer total={120} remaining={timeLeft} size={140} color={timerColor}/>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:28,fontWeight:600,color:timerColor,marginTop:8 }}>
              {formatDuration(timeLeft)}
            </p>
            <p style={{ fontSize:12,color:'#3D5A80',marginTop:4 }}>Time Remaining</p>
          </div>

          {/* Question Progress */}
          <div>
            <p style={{ fontSize:11,color:'#3D5A80',fontWeight:500,letterSpacing:'0.5px',marginBottom:10 }}>QUESTION PROGRESS</p>
            {questions.map((q,i) => (
              <div key={q.id} style={{ display:'flex',alignItems:'center',gap:10,marginBottom:8 }}>
                <div style={{
                  width:24,height:24,borderRadius:'50%',flexShrink:0,
                  background: completed[i]?'rgba(16,185,129,0.15)':i===qIdx?'rgba(0,212,255,0.15)':'rgba(255,255,255,0.04)',
                  border:`1px solid ${completed[i]?'rgba(16,185,129,0.40)':i===qIdx?'rgba(0,212,255,0.40)':'rgba(255,255,255,0.06)'}`,
                  display:'flex',alignItems:'center',justifyContent:'center',
                  fontSize:11,fontWeight:600,
                  color:completed[i]?'#10B981':i===qIdx?'#00D4FF':'#3D5A80',
                }}>
                  {completed[i]?<CheckCircle size={12}/>:i+1}
                </div>
                <p style={{ fontSize:12,color:i===qIdx?'#E8F0FF':completed[i]?'#3D5A80':'#3D5A80',flex:1,lineHeight:1.4,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>
                  {q.text.slice(0,45)}...
                </p>
              </div>
            ))}
          </div>

          {/* AI Status */}
          <div style={{ marginTop:'auto',padding:'14px',background:'rgba(0,212,255,0.04)',border:'1px solid rgba(0,212,255,0.10)',borderRadius:10 }}>
            <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:8 }}>
              <div style={{ width:8,height:8,borderRadius:'50%',background:'#00D4FF',animation:'pulse 1s ease-in-out infinite' }}/>
              <p style={{ fontSize:12,color:'#00D4FF',fontWeight:500 }}>AI Analysis Active</p>
            </div>
            <p style={{ fontSize:11,color:'#3D5A80',lineHeight:1.5 }}>NLP · Emotion · Voice signals are being captured and analyzed in real-time.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
