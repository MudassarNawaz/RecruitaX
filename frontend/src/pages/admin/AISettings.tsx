import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { adminApi } from '../../api/admin.api';
import type { AIModelStatus } from '../../api/admin.api';

const schema = z.object({
  speech_model: z.literal('base'),
  transcription_language: z.enum(['en', 'ur', 'auto']),
  semantic_weight: z.number().int().min(50).max(100),
  min_transcript_words: z.number().int().min(1).max(50),
  audio_diagnostics: z.boolean(), video_diagnostics: z.boolean(),
  shortlist_pct: z.number().min(1).max(100),
});
type SettingsForm = z.infer<typeof schema>;

export default function AISettings() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState<AIModelStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [savedModel, setSavedModel] = useState<string | null>(null);
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<SettingsForm>({ resolver: zodResolver(schema) });
  const model = watch('speech_model');
  const semanticWeight = watch('semantic_weight');
  const checkService = async (waitForStartup = false) => {
    const maxAttempts = waitForStartup ? 60 : 1;
    setChecking(waitForStartup);
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const { data } = await adminApi.getAIModelStatus();
        setService(data);
        if (!waitForStartup || !data.starting) return;
        if (attempt === maxAttempts - 1) {
          setService({ ...data, starting: false, error: 'AI service is taking longer than expected. Check the backend terminal for model-loading errors.' });
          return;
        }
        await new Promise(resolve => window.setTimeout(resolve, 2000));
      }
    } catch {
      setService({ online: false, error: 'Could not check the AI service.' });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    adminApi.getAIConfig().then(({ data }) => {
      if (!cancelled) { reset({ ...data.analysis_settings, shortlist_pct: data.shortlist_pct }); setSavedModel(data.analysis_settings.speech_model); setLoaded(true); }
    }).catch(() => { if (!cancelled) { setError('Could not load AI settings. Reload to retry.'); toast.error('Could not load AI settings.'); } });
    void checkService();
    return () => { cancelled = true; };
  }, [reset]);

  const save = async ({ shortlist_pct, ...analysis_settings }: SettingsForm) => {
    try {
      const { data } = await adminApi.updateAIConfig({ nlp_weight: 100, emotion_weight: 0, voice_weight: 0, shortlist_pct, analysis_settings });
      reset({ ...data.analysis_settings, shortlist_pct: data.shortlist_pct });
      setSavedModel(data.analysis_settings.speech_model);
      toast.success('Settings saved for future analysis runs.');
      void checkService();
    } catch (failure) {
      toast.error(isAxiosError<{ detail?: string }>(failure) ? failure.response?.data?.detail || 'Could not save settings.' : 'Could not save settings.');
    }
  };

  return <motion.div variants={staggerContainer} initial="hidden" animate="show">
    <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
      <h2 style={{ color: 'var(--text-primary)', fontFamily: 'Sora,sans-serif', fontSize: 26 }}>AI Settings</h2>
      <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Answer-content assessment and separate recording diagnostics. HR makes the final decision.</p>
    </motion.div>
    {error ? <EmptyState title="Settings unavailable" description={error}/> : !loaded ? <LoadingSkeleton variant="card" height={310}/> :
      <form onSubmit={handleSubmit(save)} style={{ display: 'grid', gap: 20 }}>
        <motion.section variants={fadeInUp} className="card">
          <h3 style={{ marginBottom: 16 }}>Transcription</h3>
          <label>Whisper model<select className="select-dark" {...register('speech_model')}>
            <option value="base">Whisper Base</option>
          </select></label>
          <p style={{ color: 'var(--text-secondary)', margin: '10px 0 16px' }}>Whisper Base is the supported transcription model for this installation.</p>
          <label>Transcription language<select className="select-dark" {...register('transcription_language')}>
            <option value="en">English</option><option value="ur">Urdu — transcript/manual review only</option><option value="auto">Detect language automatically</option>
          </select></label>
          <p style={{ color: 'var(--text-secondary)', marginTop: 10 }}>The current content matcher supports English references. Non-English transcripts require human review, not a zero score.</p>
          <p role="status" style={{ color: 'var(--cyan)', marginTop: 16 }}>
            {model !== savedModel ? 'Unsaved model selection. Save before restarting the AI service.' : service?.online && service.ready && service.analysis_options_v1 && service.components?.whisper?.model === model
              ? `Active model: ${model}. Ready.` : checking ? 'AI service is starting and loading its models…' : `Not ready for the selected settings. ${service?.error || 'Check the AI service after saving.'}`}
          </p>
          <button type="button" className="btn-ghost" disabled={checking} onClick={() => void checkService(true)} style={{ marginTop: 10 }}>
            {checking ? 'Starting AI service…' : 'Check service'}
          </button>
        </motion.section>
        <motion.section variants={fadeInUp} className="card">
          <h3 style={{ marginBottom: 16 }}>Content assessment</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>NLP contributes 100% of the advisory score. Sentence-BERT compares answers with private, HR-reviewed example answers. It does not establish factual correctness or hiring suitability.</p>
          <label>Semantic similarity share ({semanticWeight}%; reference-term coverage {100 - semanticWeight}%)
            <input type="range" min={50} max={100} className="slider-dark" {...register('semantic_weight', { valueAsNumber: true })}/>
          </label>
          <label style={{ display: 'block', marginTop: 16 }}>Minimum transcript words for automatic assessment
            <input className="input-dark" type="number" min={1} max={50} {...register('min_transcript_words', { valueAsNumber: true })}/>
          </label>
          <p style={{ color: 'var(--text-secondary)', marginTop: 10 }}>Shorter transcripts are sent for review. Length and grammar do not award extra marks. Validate changes against independently reviewed answers before relying on scores.</p>
        </motion.section>
        <motion.section variants={fadeInUp} className="card">
          <h3 style={{ marginBottom: 16 }}>Recording diagnostics — no scoring weight</h3>
          <label style={{ display: 'block', marginBottom: 12 }}><input type="checkbox" {...register('audio_diagnostics')}/> Audio: detected word rate, pauses, fillers, fluency, pitch, level and clipping</label>
          <label><input type="checkbox" {...register('video_diagnostics')}/> Video: sampled-frame decoding and brightness</label>
          <p style={{ color: 'var(--text-secondary)', marginTop: 12 }}>These measurements help review recording quality. They do not infer emotion, confidence, personality or competence and never affect ranking.</p>
        </motion.section>
        <motion.section variants={fadeInUp} className="card">
          <label>Top percentage to suggest to HR<input className="input-dark" type="number" min={1} max={100} {...register('shortlist_pct', { valueAsNumber: true })}/></label>
          <p style={{ color: 'var(--text-secondary)', marginTop: 12 }}>Suggestions never automatically select, reject or shortlist candidates. Existing results are not recalculated when settings change.</p>
        </motion.section>
        {Object.entries(errors).map(([key, value]) => <p key={key} role="alert" style={{ color: 'var(--danger)' }}>{value.message}</p>)}
        <button className="btn-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save Settings'}</button>
      </form>}
  </motion.div>;
}
