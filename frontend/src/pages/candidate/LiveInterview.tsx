// src/pages/candidate/LiveInterview.tsx
// ★ NO Layout wrapper — full-screen interview room
import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Video, VideoOff, Volume2, CheckCircle, Send, ArrowLeft, X } from 'lucide-react';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { RecordingIndicator } from '../../components/shared/RecordingIndicator';
import { AIBadge } from '../../components/shared/AIBadge';
import { responsesApi, interviewsApi } from '../../api/interviews.api';

import { formatDuration } from '../../utils/formatters';
import toast from 'react-hot-toast';
import { isAxiosError } from 'axios';
import { useSessionEventRecorder } from '../../hooks/useSessionEvents';

type Phase = 'permission' | 'countdown' | 'active' | 'submitting' | 'done';

interface LiveQuestion {
  id: string;
  text: string;
  timeLimitSecs: number;
}

const DEFAULT_TIME_LIMIT = 120;

export default function LiveInterview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { start: startObservations, stop: stopObservations, record: recordObservation } = useSessionEventRecorder(id);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  /** Session token from POST /start — the backend links each answer by this. */
  const sessionIdRef = useRef<string>('');
  /** Wall-clock start of the current recording, for words-per-minute. */
  const recordStartRef = useRef<number>(0);
  /** Guards against the timer and the Submit button firing together. */
  const submitLockRef = useRef(false);
  /** Latest submit handler, so the countdown interval never calls a stale one. */
  const submitRef = useRef<(() => void) | null>(null);

  const [phase, setPhase] = useState<Phase>('permission');
  const [countdownNumber, setCountdownNumber] = useState(3);
  const [qIdx, setQIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DEFAULT_TIME_LIMIT);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [submittingQ, setSubmittingQ] = useState(false);
  const [starting, setStarting] = useState(false);
  const [questions, setQuestions] = useState<LiveQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [completed, setCompleted] = useState<boolean[]>([]);

  // Fetch real questions from backend based on interview id
  useEffect(() => {
    if (!id) return;
    interviewsApi.getQuestions(id)
      .then(res => {
        const qs: LiveQuestion[] = (res.data as unknown as Array<Record<string, unknown>>).map(q => ({
          id: String(q.id ?? q.question_id ?? ''),
          text: String(q.text ?? q.question_text ?? ''),
          timeLimitSecs: Number(q.time_limit_secs ?? q.timeLimitSecs ?? DEFAULT_TIME_LIMIT) || DEFAULT_TIME_LIMIT,
        })).filter(q => q.id && q.text);

        if (qs.length === 0) {
          // No placeholder questions: their fake ids would fail the responses
          // insert and silently lose the candidate's answers.
          setLoadError('No questions are configured for this interview yet. Please contact the recruiter.');
          return;
        }
        setQuestions(qs);
        setCompleted(Array(qs.length).fill(false));
      })
      .catch(() => {
        setLoadError('Could not load the interview questions. Check your connection and try again.');
      })
      .finally(() => setLoadingQuestions(false));
  }, [id]);

  const currentQ = questions[qIdx];
  const totalQ = questions.length;
  const currentLimit = currentQ?.timeLimitSecs ?? DEFAULT_TIME_LIMIT;
  const totalTimeSecs = questions.reduce((sum, q) => sum + q.timeLimitSecs, 0);

  // Prevent back navigation during interview
  useEffect(() => {
    const handlePopState = () => { window.history.pushState(null, '', window.location.href); };
    window.history.pushState(null, '', window.location.href);
    window.addEventListener('popstate', handlePopState);
    window.onbeforeunload = () => 'Leave interview? Progress will be lost.';
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.onbeforeunload = null;
    };
  }, []);

  // Always release browser devices when the interview screen is left, including
  // an explicit Leave action, a route change, or a failed completion request.
  useEffect(() => () => {
    if (mediaRef.current?.state === 'recording') mediaRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    window.speechSynthesis?.cancel();
  }, []);

  // Camera permission + interview session handshake
  const requestPermissions = async () => {
    if (!id || starting) return;
    setStarting(true);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      setStarting(false);
      toast.error('Camera/microphone access required for interview.');
      return;
    }

    // Open the server-side session before progressing. The server only accepts
    // answers attached to this active, authorised session.
    try {
      const { data } = await interviewsApi.start(id);
      if (!data.sessionId) throw new Error('The interview session could not be created.');
      sessionIdRef.current = data.sessionId;
    } catch (error) {
      stream.getTracks().forEach(track => track.stop());
      setStarting(false);
      const serverDetail = isAxiosError<{ detail?: string }>(error) ? error.response?.data?.detail : undefined;
      const detail = serverDetail || (error instanceof Error ? error.message : 'This interview is not available to start.');
      toast.error(detail);
      return;
    }

    streamRef.current = stream;
    startObservations(stream, sessionIdRef.current);
    setStarting(false);
    setPhase('countdown');
    setCountdownNumber(3);
  };

  const startRecording = useCallback(() => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    recordStartRef.current = Date.now();
    try {
      const mr = new MediaRecorder(streamRef.current, { mimeType: 'video/webm;codecs=vp9' });
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.start(250);
      mediaRef.current = mr;
    } catch {
      const mr = new MediaRecorder(streamRef.current);
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.start(250);
      mediaRef.current = mr;
    }
  }, []);

  const stopRecording = useCallback((): Promise<Blob> => {
    return new Promise(resolve => {
      const mr = mediaRef.current;
      if (!mr || mr.state === 'inactive') { resolve(new Blob()); return; }
      mr.onstop = () => resolve(new Blob(chunksRef.current, { type: 'video/webm' }));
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

  // Per-question countdown. The limit comes from the question itself, so a HARD
  // 180s question is no longer cut off at 120s.
  useEffect(() => {
    if (phase !== 'active') return;
    setTimeLeft(currentLimit);
    const t = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(t);
          // Read through a ref: the interval outlives the render that created it.
          submitRef.current?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, qIdx, currentLimit]);

  // TTS auto-play
  useEffect(() => {
    if (phase !== 'active' || !currentQ) return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(currentQ.text);
      utt.rate = 0.9; utt.pitch = 1;
      window.speechSynthesis.speak(utt);
    }
  }, [phase, qIdx, currentQ]);

  const handleSubmitAnswer = useCallback(async () => {
    // The timer and the Submit button can fire in the same tick.
    if (submitLockRef.current || !currentQ || !id) return;
    submitLockRef.current = true;
    setSubmittingQ(true);

    const durationSecs = recordStartRef.current
      ? Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000))
      : currentLimit;
    const blob = await stopRecording();
    const isLast = qIdx + 1 >= totalQ;

    // Awaited, not fire-and-forget: on the final question the component unmounts
    // moments later, which used to abort the upload and lose the answer.
    let uploaded = false;
    if (blob.size > 0) {
      try {
        await responsesApi.submit({
          sessionId: sessionIdRef.current,
          interviewId: id,
          questionId: currentQ.id,
          videoBlob: blob,
          durationSecs,
        });
        uploaded = true;
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Please check your connection and try again.';
        toast.error(`Could not upload answer ${qIdx + 1}. ${detail}`);
      }
    } else {
      toast.error('No video was recorded for this answer.');
    }

    if (!uploaded) {
      // Do not move forward or complete a partial interview. Re-open recording
      // so the candidate can retry the same answer safely.
      startRecording();
      setSubmittingQ(false);
      submitLockRef.current = false;
      return;
    }

    setCompleted(c => { const n = [...c]; n[qIdx] = true; return n; });

    if (isLast) {
      // Kicks off the AI pipeline server-side. Nothing was ever scored before
      // because this call did not exist.
      try {
        await stopObservations();
        await interviewsApi.complete(id);
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Please try submitting the final answer again.';
        toast.error(`Could not complete the interview. ${detail}`);
        if (streamRef.current) startObservations(streamRef.current, sessionIdRef.current);
        startRecording();
        setSubmittingQ(false);
        submitLockRef.current = false;
        return;
      }

      streamRef.current?.getTracks().forEach(t => t.stop());
      window.speechSynthesis?.cancel();
      setPhase('done');
      setSubmittingQ(false);
      setTimeout(() => navigate(`/candidate/interview/${id}/complete`), 1500);
      return;
    }

    setQIdx(qIdx + 1);
    chunksRef.current = [];
    startRecording();
    setSubmittingQ(false);
    submitLockRef.current = false;
  }, [qIdx, totalQ, currentQ, currentLimit, stopRecording, startRecording, id, navigate, stopObservations, startObservations]);

  // Keep the interval's view of the handler fresh without re-arming the timer.
  useEffect(() => { submitRef.current = handleSubmitAnswer; }, [handleSubmitAnswer]);

  const toggleMic = () => {
    recordObservation(micEnabled ? 'microphone_disabled' : 'microphone_enabled');
    streamRef.current?.getAudioTracks().forEach(t => { t.enabled = !micEnabled; });
    setMicEnabled(!micEnabled);
  };

  const toggleCam = () => {
    recordObservation(camEnabled ? 'camera_disabled' : 'camera_enabled');
    streamRef.current?.getVideoTracks().forEach(t => { t.enabled = !camEnabled; });
    setCamEnabled(!camEnabled);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else toast.error('Fullscreen is not supported here. It is optional; you can continue your interview.');
    } catch {
      toast.error('Could not change fullscreen. It is optional; you can continue your interview.');
    }
  };

  const timerColor = timeLeft > 30 ? 'var(--cyan)' : timeLeft > 10 ? 'var(--warning)' : 'var(--danger)';

  // ─── Permission Screen ───────────────────────────────────────────────────
  if (phase === 'permission') return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: 'center', maxWidth: 500 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 40 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width: 36, height: 36, borderRadius: 8 }} />
          <span style={{ fontFamily: '"Sora",sans-serif', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>Recruita<span style={{ color: 'var(--cyan)' }}>X</span></span>
        </div>
        <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'rgba(0,212,255,0.10)', border: '1px solid rgba(0,212,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
          <Video size={36} color="var(--cyan)" />
        </div>
        <h1 style={{ fontFamily: '"Sora",sans-serif', fontSize: 28, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>Ready to Interview?</h1>
        {loadingQuestions
          ? <p style={{ color: 'var(--text-secondary)', fontSize: 15, marginBottom: 32 }}>Loading interview questions...</p>
          : loadError
            ? <p style={{ color: 'var(--danger)', fontSize: 14, lineHeight: 1.7, marginBottom: 8 }}>{loadError}</p>
            : <p style={{ color: 'var(--text-secondary)', fontSize: 15, lineHeight: 1.7, marginBottom: 8 }}>
                This interview has <strong style={{ color: 'var(--text-primary)' }}>{totalQ} questions</strong>, {Math.round(totalTimeSecs / 60)} minutes in total.
              </p>
        }
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 32 }}>Camera and microphone access are required. Make sure you're in a quiet environment.</p>
        <div className="ai-insight" style={{ marginBottom: 28, textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}><AIBadge label="Interview recording" /></div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Your recording will be transcribed and compared with job-specific reference answers for HR review. Facial emotions and vocal confidence are not scored. Speak clearly; HR makes the final decision.</p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10 }}>Starting also records page visibility, optional fullscreen changes, and camera/microphone interruptions or switches. You and your recruiter can review these timestamps. They do not affect your score or automatically indicate cheating. Speech rate, pauses, and recording quality are descriptive only.</p>
        </div>
        <button onClick={requestPermissions} disabled={loadingQuestions || starting || totalQ === 0} className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center', marginBottom: 16, opacity: (loadingQuestions || starting || totalQ === 0) ? 0.5 : 1 }}>
          {loadingQuestions ? 'Loading...' : starting ? 'Starting session...' : 'Allow Camera & Start Interview'}
        </button>
        <button onClick={() => navigate('/candidate/interviews')} style={{ width: '100%', background: 'transparent', border: '1px solid rgba(var(--neutral-rgb),0.08)', color: 'var(--text-secondary)', height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontSize: 14, fontWeight: 500 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(var(--neutral-rgb),0.04)'; e.currentTarget.style.color = 'var(--text-primary)'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; }}>
          <ArrowLeft size={16} /> Back to Interviews
        </button>
      </motion.div>
    </div>
  );

  // ─── Countdown ───────────────────────────────────────────────────────────
  if (phase === 'countdown') return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <AnimatePresence mode="wait">
        <motion.div key={countdownNumber} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.2 }} transition={{ duration: 0.3 }} style={{ textAlign: 'center' }}>
          <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 100, fontWeight: 600, color: 'var(--cyan)', lineHeight: 1 }}>{countdownNumber}</p>
          <p style={{ color: 'var(--text-secondary)', fontSize: 18 }}>Interview starting...</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );

  // ─── Done Screen ─────────────────────────────────────────────────────────
  if (phase === 'done') return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} style={{ textAlign: 'center' }}>
        <CheckCircle size={64} color="var(--success)" style={{ marginBottom: 16 }} />
        <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Interview Complete!</p>
        <p style={{ color: 'var(--text-secondary)' }}>Redirecting to results...</p>
      </motion.div>
    </div>
  );

  // ─── Active Interview Room ────────────────────────────────────────────────
  if (!currentQ) return null;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', display: 'flex', flexDirection: 'column' }}>
      {/* Top Bar */}
      <div className="min-h-[60px] bg-[var(--void)] border-b border-[var(--border)] flex flex-wrap items-center justify-between px-4 sm:px-6 py-2 gap-3 shrink-0">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width: 30, height: 30, borderRadius: 6 }} />
          <span style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Recruita<span style={{ color: 'var(--cyan)' }}>X</span></span>
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>· AI Interview Session</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <AIBadge label="Interview recording" />
          <button type="button" onClick={() => void toggleFullscreen()} className="btn-ghost" style={{ height: 36, fontSize: 12 }}>Toggle fullscreen</button>
          <RecordingIndicator />
          <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, color: 'var(--text-secondary)' }}>Q{qIdx + 1}/{totalQ}</span>
          <div style={{ width: 1, height: 24, background: 'rgba(var(--neutral-rgb),0.1)' }} />
          <button onClick={() => { if (window.confirm('Leave interview? Your progress will be lost.')) navigate('/candidate/interviews') }} style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, padding: '6px 10px', borderRadius: 6 }} onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'; }} onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}>
            <X size={16} /> Leave
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] overflow-y-auto lg:overflow-hidden">
        {/* Camera + Question */}
        <div className="flex flex-col p-4 sm:p-6 gap-4 lg:overflow-y-auto">
          {/* Camera Feed */}
          <div style={{ position: 'relative', flex: 1, background: 'var(--deep)', borderRadius: 16, border: '1px solid rgba(var(--neutral-rgb),0.06)', overflow: 'hidden', maxHeight: 360 }}>
            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            {/* Face detection brackets */}
            {[['top:16px', 'left:16px'], ['top:16px', 'right:16px'], ['bottom:16px', 'left:16px'], ['bottom:16px', 'right:16px']].map((pos, i) => (
              <div key={i} style={{
                position: 'absolute', ...Object.fromEntries(pos.map((v, j) => [j === 0 ? 'top' : j === 1 ? 'left' : 'right', v])), width: 24, height: 24, border: `2px solid rgba(0,212,255,0.5)`, borderRadius: 2,
                ...(i === 0 ? { borderRight: 'none', borderBottom: 'none' } : i === 1 ? { borderLeft: 'none', borderBottom: 'none' } : i === 2 ? { borderRight: 'none', borderTop: 'none' } : { borderLeft: 'none', borderTop: 'none' })
              }} />
            ))}
            {!camEnabled && <div style={{ position: 'absolute', inset: 0, background: 'rgba(var(--deep-rgb),0.90)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><VideoOff size={40} color="var(--text-muted)" /></div>}
            <div style={{ position: 'absolute', top: 12, right: 12 }}><RecordingIndicator /></div>
          </div>

          {/* Question Card */}
          <AnimatePresence mode="wait">
            <motion.div key={qIdx} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              style={{ background: 'rgba(13,22,38,0.95)', border: '1px solid rgba(0,212,255,0.15)', borderLeft: '3px solid var(--cyan)', borderRadius: 14, padding: '20px 24px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <span style={{ padding: '3px 10px', background: 'rgba(27,79,216,0.15)', border: '1px solid rgba(27,79,216,0.30)', borderRadius: 20, fontSize: 11, color: 'var(--interactive)', fontWeight: 600 }}>Q{qIdx + 1}</span>
                <AIBadge label="AI Question" />
                <button onClick={() => { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(currentQ.text); u.rate = 0.9; window.speechSynthesis.speak(u); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                  <Volume2 size={14} />Re-read
                </button>
              </div>
              <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.6 }}>{currentQ.text}</p>
            </motion.div>
          </AnimatePresence>

          {/* Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={toggleMic} className={micEnabled ? 'btn-icon' : 'btn-danger'} style={{ width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {micEnabled ? <Mic size={18} color="var(--text-primary)" /> : <MicOff size={18} color="var(--text-primary)" />}
              </button>
              <button onClick={toggleCam} className={camEnabled ? 'btn-icon' : 'btn-danger'} style={{ width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {camEnabled ? <Video size={18} color="var(--text-primary)" /> : <VideoOff size={18} color="var(--text-primary)" />}
              </button>
            </div>
            <button onClick={handleSubmitAnswer} className="btn-primary" style={{ height: 46, fontSize: 14 }} disabled={submittingQ}>
              {submittingQ ? 'Submitting...' : <><Send size={16} />{qIdx + 1 < totalQ ? 'Submit & Next' : 'Submit Final Answer'}</>}
            </button>
          </div>
        </div>

        {/* Right Panel */}
        <div className="bg-[var(--deep)] lg:border-l border-[var(--border)] flex flex-col p-4 sm:p-5 gap-4 lg:overflow-y-auto">
          {/* Timer */}
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <CountdownTimer total={currentLimit} remaining={timeLeft} size={140} color={timerColor} />
            <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 28, fontWeight: 600, color: timerColor, marginTop: 8 }}>
              {formatDuration(timeLeft)}
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Time Remaining</p>
          </div>

          {/* Question Progress */}
          <div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500, letterSpacing: '0.5px', marginBottom: 10 }}>QUESTION PROGRESS</p>
            {questions.map((q, i) => (
              <div key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div style={{
                  width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                  background: completed[i] ? 'rgba(16,185,129,0.15)' : i === qIdx ? 'rgba(0,212,255,0.15)' : 'rgba(var(--neutral-rgb),0.04)',
                  border: `1px solid ${completed[i] ? 'rgba(16,185,129,0.40)' : i === qIdx ? 'rgba(0,212,255,0.40)' : 'rgba(var(--neutral-rgb),0.06)'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 600,
                  color: completed[i] ? 'var(--success)' : i === qIdx ? 'var(--cyan)' : 'var(--text-muted)',
                }}>
                  {completed[i] ? <CheckCircle size={12} /> : i + 1}
                </div>
                <p style={{ fontSize: 12, color: i === qIdx ? 'var(--text-primary)' : completed[i] ? 'var(--text-muted)' : 'var(--text-muted)', flex: 1, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {q.text.slice(0, 45)}...
                </p>
              </div>
            ))}
          </div>

          {/* AI Status */}
          <div style={{ marginTop: 'auto', padding: '14px', background: 'rgba(0,212,255,0.04)', border: '1px solid rgba(0,212,255,0.10)', borderRadius: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--cyan)', animation: 'pulse 1s ease-in-out infinite' }} />
              <p style={{ fontSize: 12, color: 'var(--cyan)', fontWeight: 500 }}>AI Analysis Active</p>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>NLP · Emotion · Voice signals are being captured and analyzed in real-time.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
