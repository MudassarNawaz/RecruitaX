import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Mic, RefreshCw, Video, CheckCircle } from 'lucide-react';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { practiceApi } from '../../api/practice.api';
import type { PracticeQuestion, PracticeFeedback } from '../../api/practice.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { staggerContainer, fadeInUp } from '../../constants/animations';

type Phase = 'setup' | 'ready' | 'recording' | 'evaluating' | 'feedback' | 'done';
const message = (error: unknown) => isAxiosError<{ detail?: string }>(error)
  ? error.response?.data?.detail || 'Could not reach practice analysis. Please retry.'
  : error instanceof Error ? error.message : 'Practice failed. Please retry.';

export default function PracticeInterview() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('setup');
  const [starting, setStarting] = useState(false);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(60);
  const [results, setResults] = useState<PracticeFeedback[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const pendingBlob = useRef<Blob | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const finishRef = useRef<() => void>(() => {});
  const current = questions[index];
  const feedback = results.find(item => item.questionId === current?.id);

  const stopMedia = () => {
    if (recorder.current && recorder.current.state !== 'inactive') {
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    const request = new AbortController();
    practiceApi.questions(request.signal).then(({ data }) => setQuestions(data))
      .catch(failure => { if (!request.signal.aborted) setError(message(failure)); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => {
      mounted.current = false;
      request.abort(); controller.current?.abort();
      stopMedia(); pendingBlob.current = null;
    };
  }, []);
  useEffect(() => { if (video.current) video.current.srcObject = stream.current; }, [phase]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const deadline = Date.now() + 60000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) { clearInterval(timer); finishRef.current(); }
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  const start = async () => {
    setStarting(true); setError('');
    const request = new AbortController(); controller.current = request;
    try {
      await practiceApi.ready(request.signal);
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Recording requires a supported browser and HTTPS or localhost.');
      let media: MediaStream;
      try { media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
      catch { media = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      if (!mounted.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media; setPhase('ready');
    } catch (failure) { if (mounted.current) { setError(message(failure)); toast.error(message(failure)); } }
    finally { if (mounted.current) setStarting(false); }
  };
  const evaluate = async (blob: Blob) => {
    setPhase('evaluating'); setError('');
    const request = new AbortController(); controller.current = request;
    try {
      const { data } = await practiceApi.evaluate(current.id, blob, request.signal);
      if (!mounted.current) return;
      setResults(previous => [...previous.filter(item => item.questionId !== data.questionId), data]);
      pendingBlob.current = null; setPhase('feedback');
    } catch (failure) {
      if (!mounted.current) return;
      setError(message(failure)); toast.error(message(failure)); setPhase('feedback');
    }
  };
  const record = () => {
    setError(''); pendingBlob.current = null;
    setResults(previous => previous.filter(item => item.questionId !== current.id));
    if (!stream.current?.getAudioTracks().some(track => track.readyState === 'live')) {
      setError('Microphone disconnected. Restart practice to reconnect.'); stopMedia(); setPhase('setup'); return;
    }
    try {
      const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4', 'audio/webm'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error('Your browser cannot record WebM or MP4. Try Chrome or Edge.');
      const next = new MediaRecorder(stream.current, { mimeType: mime, videoBitsPerSecond: 350000, audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      let size = 0, failed = false;
      next.ondataavailable = event => {
        if (!mounted.current) return;
        size += event.data.size;
        if (size > 5 * 1024 * 1024) {
          failed = true; chunks.length = 0;
          if (next.state !== 'inactive') next.stop();
          setError('Recording exceeded 5 MB. Try a shorter answer.'); setPhase('ready');
        } else if (!failed && event.data.size) chunks.push(event.data);
      };
      next.onerror = () => { failed = true; if (mounted.current) { setError('Recording failed. Check your microphone and retry.'); setPhase('ready'); } };
      next.onstop = () => {
        if (!mounted.current || failed) return;
        const blob = new Blob(chunks, { type: next.mimeType });
        if (!blob.size) { setError('No audio was recorded. Please try again.'); setPhase('ready'); return; }
        pendingBlob.current = blob; void evaluate(blob);
      };
      recorder.current = next; next.start(1000); setRemaining(60); setPhase('recording');
    } catch (failure) { setError(message(failure)); }
  };
  const finish = () => {
    if (recorder.current?.state === 'recording') { setPhase('evaluating'); recorder.current.stop(); }
  };
  finishRef.current = finish;
  const next = () => {
    pendingBlob.current = null; setError('');
    if (index + 1 === questions.length) { stopMedia(); setPhase('done'); }
    else { setIndex(index + 1); setPhase('ready'); }
  };
  const reset = () => { stopMedia(); setResults([]); setIndex(0); setError(''); pendingBlob.current = null; setPhase('setup'); };
  const measured = results.filter(item => item.score !== null);
  const average = measured.length ? measured.reduce((sum, item) => sum + item.score!, 0) / measured.length : null;

  return <motion.main variants={staggerContainer} initial="hidden" animate="show" style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px 80px' }}>
    <button className="btn-ghost" onClick={() => {
      if (phase === 'setup' || phase === 'done' || window.confirm('Leave practice? Your answers and feedback will be discarded.')) navigate('/candidate/dashboard');
    }}><ArrowLeft size={16}/>Back to Dashboard</button>
    <motion.section variants={fadeInUp} style={{ margin: '24px 0' }}>
      <h1>Practice Interview</h1>
      <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Private AI feedback for you. HR cannot access practice results. Feedback disappears when you leave or refresh.</p>
    </motion.section>
    {loading ? <LoadingSkeleton variant="card" height={240}/> : !questions.length ? <EmptyState title="Practice unavailable" description={error || 'No practice questions are available.'}/> : <>
      {error && <p role="alert" style={{ color: 'var(--danger)', marginBottom: 16 }}>{error}</p>}
      {phase === 'setup' && <motion.section variants={fadeInUp} className="card">
        <h2>Prepare with {questions.length} workplace questions</h2>
        <p style={{ margin: '16px 0', color: 'var(--text-secondary)' }}>Read each question, then record up to 60 seconds. AI transcribes your answer and compares its content with an example. You can review your transcript and speaking rate after each answer.</p>
        <p style={{ marginBottom: 20, color: 'var(--text-secondary)' }}>Your recording is sent to the AI service for processing using temporary files that are deleted afterward. No practice interview or result is saved to your account. A microphone is required; camera is optional.</p>
        <button className="btn-primary" disabled={starting} onClick={() => void start()}><Video size={18}/>{starting ? 'Checking AI and microphone...' : 'Start Practice'}</button>
      </motion.section>}
      {['ready', 'recording', 'evaluating', 'feedback'].includes(phase) && <section className="card" style={{ display: 'grid', gap: 20 }}>
        <p style={{ color: 'var(--violet)' }}>Question {index + 1} of {questions.length}</p>
        <h2>{current.text}</h2>
        {['ready', 'recording'].includes(phase) && <>
          <video ref={video} autoPlay muted playsInline style={{ width: '100%', maxHeight: 300, background: 'var(--deep)', borderRadius: 12 }}/>
          <p role="status" style={{ color: 'var(--text-secondary)' }}>{phase === 'recording' ? `Recording: ${remaining} seconds remaining` : 'Read the question, then start your answer.'}</p>
          <button className="btn-primary" onClick={phase === 'recording' ? finish : record}><Mic size={18}/>{phase === 'recording' ? 'Finish answer and evaluate' : 'Record answer'}</button>
        </>}
        {phase === 'evaluating' && <div role="status"><LoadingSkeleton variant="card" height={100}/><p>AI is transcribing and evaluating your answer. This may take a few minutes.</p></div>}
        {phase === 'feedback' && <>
          {feedback && <>
            <h3>Answer-content score: {feedback.score === null ? 'Not available' : `${feedback.score.toFixed(1)} / 100`}</h3>
            <p>{feedback.note}</p>
            <h3>Your transcript</h3><p style={{ whiteSpace: 'pre-wrap' }}>{feedback.transcript || 'No speech was detected.'}</p>
            <p>Speaking rate: {feedback.wordsPerMinute ?? 'Not measured'} words/min · Pauses: {feedback.pauseCount ?? 'Not measured'}</p>
            <h3>Example to learn from</h3><p>{feedback.exampleAnswer}</p>
            <p style={{ color: 'var(--text-secondary)' }}>Compare the actions and details you mentioned with the example. Practise adding a clear approach, checks and outcome in your own words.</p>
          </>}
          {!feedback && pendingBlob.current && <button className="btn-primary" onClick={() => { if (pendingBlob.current) void evaluate(pendingBlob.current); }}>Retry evaluation</button>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button className="btn-ghost" onClick={() => { pendingBlob.current = null; setError(''); setPhase('ready'); }}><RefreshCw size={16}/>Record again</button>
            <button className="btn-primary" onClick={next}>{index + 1 === questions.length ? 'Finish practice' : 'Next question'}</button>
          </div>
        </>}
      </section>}
      {phase === 'done' && <motion.section variants={fadeInUp} className="card">
        <CheckCircle size={36} color="var(--success)"/><h2>Practice complete</h2>
        <p style={{ margin: '16px 0' }}>Average answer-content score: {average === null ? 'Not available' : `${average.toFixed(1)} / 100`} ({measured.length} of {questions.length} answers scored).</p>
        {results.map(result => <details key={result.questionId} style={{ marginBottom: 16 }}><summary>{questions.find(q => q.id === result.questionId)?.text} — {result.score === null ? 'Not scored' : `${result.score.toFixed(1)}/100`}</summary><p>{result.transcript}</p><p style={{ color: 'var(--text-secondary)' }}>{result.note}</p><p>Example: {result.exampleAnswer}</p></details>)}
        <button className="btn-primary" onClick={reset}><RefreshCw size={16}/>Practice again</button>
      </motion.section>}
    </>}
  </motion.main>;
}
