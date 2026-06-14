// src/pages/hr/EditJob.tsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, MapPin, DollarSign, Calendar, Plus, X, Zap, ArrowLeft, ChevronDown, Save } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { jobsApi } from '../../api/jobs.api';
import toast from 'react-hot-toast';

const schema = z.object({
  title: z.string().min(3, 'Job title required'),
  description: z.string().min(50, 'Min 50 characters'),
  location: z.string().min(2, 'Location required'),
  type: z.enum(['Full-time', 'Part-time', 'Contract', 'Remote']),
  salaryMin: z.number().min(1, 'Required'),
  salaryMax: z.number().min(1, 'Required'),
  deadline: z.string().min(1, 'Deadline required'),
  aiEnabled: z.boolean(),
  nlpWeight: z.number(),
  emotionWeight: z.number(),
  voiceWeight: z.number(),
});
type FormData = z.infer<typeof schema>;

const SUGGESTED_SKILLS = ['React', 'TypeScript', 'Node.js', 'Python', 'MongoDB', 'PostgreSQL', 'AWS', 'Docker', 'GraphQL', 'Vue.js', 'Angular', 'Java', 'Flutter'];

// Mock data for demo mode
const MOCK_JOB = {
  id: 'job-1', title: 'Senior React Developer', company: 'TechCorp',
  location: 'Lahore', type: 'Full-time' as const,
  salaryMin: 150000, salaryMax: 300000, currency: 'PKR',
  skills: ['React', 'TypeScript', 'Node.js'],
  description: 'We are looking for a Senior React Developer to join our team. You will be responsible for building and maintaining high-quality web applications using React, TypeScript, and modern frontend technologies.',
  requirements: ['5+ years of experience with React', 'Strong TypeScript skills', 'Experience with state management (Redux/Zustand)'],
  aiEnabled: true, status: 'active' as const, deadline: '2026-07-30',
  createdAt: new Date().toISOString(), applicantsCount: 24, questionsCount: 5,
  nlpWeight: 50, emotionWeight: 25, voiceWeight: 25,
};

export default function EditJob() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [requirements, setRequirements] = useState<string[]>(['']);

  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'Full-time', aiEnabled: true, nlpWeight: 50, emotionWeight: 25, voiceWeight: 25 },
  });

  const aiEnabled = watch('aiEnabled');
  const nlpW = watch('nlpWeight');
  const emotW = watch('emotionWeight');
  const voiceW = watch('voiceWeight');
  const totalWeight = nlpW + emotW + voiceW;

  // Fetch existing job data
  useEffect(() => {
    const fetchJob = async () => {
      setLoading(true);
      try {
        const res = await jobsApi.detail(id!);
        const job = res.data;
        reset({
          title: job.title, description: job.description,
          location: job.location, type: job.type as FormData['type'],
          salaryMin: job.salaryMin, salaryMax: job.salaryMax,
          deadline: job.deadline?.split('T')[0] || '',
          aiEnabled: job.aiEnabled, nlpWeight: job.nlpWeight,
          emotionWeight: job.emotionWeight, voiceWeight: job.voiceWeight,
        });
        setSkills(job.skills || []);
        setRequirements(job.requirements?.length ? job.requirements : ['']);
      } catch {
        // Demo fallback
        const job = MOCK_JOB;
        reset({
          title: job.title, description: job.description,
          location: job.location, type: job.type,
          salaryMin: job.salaryMin, salaryMax: job.salaryMax,
          deadline: job.deadline, aiEnabled: job.aiEnabled,
          nlpWeight: job.nlpWeight, emotionWeight: job.emotionWeight, voiceWeight: job.voiceWeight,
        });
        setSkills(job.skills);
        setRequirements(job.requirements);
      } finally {
        setLoading(false);
      }
    };
    fetchJob();
  }, [id, reset]);

  const addSkill = (s: string) => {
    if (s && !skills.includes(s)) setSkills([...skills, s]);
    setSkillInput('');
  };

  const onSubmit = async (data: FormData) => {
    if (skills.length === 0) { toast.error('Add at least one skill'); return; }
    if (totalWeight !== 100 && data.aiEnabled) { toast.error('AI weights must total 100%'); return; }
    setSubmitting(true);
    try {
      const payload = { ...data, skills, requirements: requirements.filter(r => r.trim()), questionIds: [] };
      await jobsApi.update(id!, payload);
      toast.success('Job updated successfully!');
      navigate('/hr/jobs');
    } catch {
      // Demo fallback
      toast.success('Job updated successfully! (Demo mode)');
      navigate('/hr/jobs');
    } finally {
      setSubmitting(false);
    }
  };

  const labelStyle = { fontSize: 12, color: '#8BA3C7', fontWeight: 500 as const, letterSpacing: '0.5px', display: 'block', marginBottom: 6 };

  if (loading) {
    return (
      <motion.div variants={staggerContainer} initial="hidden" animate="show">
        <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
          <LoadingSkeleton variant="text" width={200} height={32} />
          <div style={{ height: 8 }} />
          <LoadingSkeleton variant="text" width={300} height={16} />
        </motion.div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <LoadingSkeleton variant="card" height={300} />
            <LoadingSkeleton variant="card" height={150} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <LoadingSkeleton variant="card" height={250} />
            <LoadingSkeleton variant="card" height={100} />
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Header */}
      <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
        <button onClick={() => navigate('/hr/jobs')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', color: '#8BA3C7', fontSize: 14, cursor: 'pointer', padding: 0, marginBottom: 12 }}>
          <ArrowLeft size={16} />Back to Jobs
        </button>
        <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: '#E8F0FF', marginBottom: 4 }}>Edit Job</h2>
        <p style={{ color: '#8BA3C7', fontSize: 14 }}>Update job details and AI interview settings</p>
      </motion.div>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
          {/* Main */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Basic Info */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: '#E8F0FF', marginBottom: 20 }}>Job Details</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={labelStyle}>JOB TITLE *</label>
                  <div style={{ position: 'relative' }}>
                    <Briefcase size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80' }} />
                    <input {...register('title')} placeholder="e.g. Senior React Developer" className="input-dark" style={{ paddingLeft: 36 }} />
                  </div>
                  {errors.title && <p style={{ fontSize: 11, color: '#EF4444', marginTop: 3 }}>{errors.title.message}</p>}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>LOCATION *</label>
                    <div style={{ position: 'relative' }}>
                      <MapPin size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80' }} />
                      <input {...register('location')} placeholder="e.g. Lahore or Remote" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                    {errors.location && <p style={{ fontSize: 11, color: '#EF4444', marginTop: 3 }}>{errors.location.message}</p>}
                  </div>
                  <div>
                    <label style={labelStyle}>JOB TYPE *</label>
                    <div style={{ position: 'relative' }}>
                      <select {...register('type')} className="select-dark">
                        {['Full-time', 'Part-time', 'Contract', 'Remote'].map(t => <option key={t}>{t}</option>)}
                      </select>
                      <ChevronDown size={13} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80', pointerEvents: 'none' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>MIN SALARY (PKR)</label>
                    <div style={{ position: 'relative' }}>
                      <DollarSign size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80' }} />
                      <input {...register('salaryMin', { valueAsNumber: true })} type="number" placeholder="50000" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>MAX SALARY (PKR)</label>
                    <div style={{ position: 'relative' }}>
                      <DollarSign size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80' }} />
                      <input {...register('salaryMax', { valueAsNumber: true })} type="number" placeholder="100000" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>DEADLINE *</label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80' }} />
                      <input {...register('deadline')} type="date" className="input-dark" style={{ paddingLeft: 36, colorScheme: 'dark' }} />
                    </div>
                    {errors.deadline && <p style={{ fontSize: 11, color: '#EF4444', marginTop: 3 }}>{errors.deadline.message}</p>}
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>JOB DESCRIPTION *</label>
                  <textarea {...register('description')} className="textarea-dark" rows={5} placeholder="Describe the role, responsibilities, and what makes it exciting..." />
                  {errors.description && <p style={{ fontSize: 11, color: '#EF4444', marginTop: 3 }}>{errors.description.message}</p>}
                </div>
              </div>
            </motion.div>

            {/* Skills */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: '#E8F0FF', marginBottom: 16 }}>Required Skills</h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addSkill(skillInput))} placeholder="Type a skill and press Enter" className="input-dark" style={{ flex: 1 }} />
                <button type="button" onClick={() => addSkill(skillInput)} className="btn-primary" style={{ height: 44 }}><Plus size={16} /></button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {skills.map(s => (
                  <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', background: 'rgba(37,99,235,0.15)', border: '1px solid rgba(37,99,235,0.30)', borderRadius: 20, fontSize: 12, color: '#60A5FA' }}>
                    {s}<button type="button" onClick={() => setSkills(sk => sk.filter(x => x !== s))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3D5A80', padding: 0, display: 'flex', alignItems: 'center' }}><X size={12} /></button>
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 11, color: '#3D5A80', marginBottom: 8 }}>SUGGESTED:</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SUGGESTED_SKILLS.filter(s => !skills.includes(s)).map(s => (
                  <button key={s} type="button" onClick={() => addSkill(s)} style={{ padding: '4px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 20, fontSize: 11, color: '#3D5A80', cursor: 'pointer' }}>+{s}</button>
                ))}
              </div>
            </motion.div>

            {/* Requirements */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: '#E8F0FF', marginBottom: 16 }}>Requirements</h3>
              {requirements.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input value={r} onChange={e => { const n = [...requirements]; n[i] = e.target.value; setRequirements(n); }} placeholder={`Requirement ${i + 1}`} className="input-dark" style={{ flex: 1 }} />
                  {requirements.length > 1 && <button type="button" onClick={() => setRequirements(rr => rr.filter((_, j) => j !== i))} className="btn-icon"><X size={14} /></button>}
                </div>
              ))}
              <button type="button" onClick={() => setRequirements([...requirements, ''])} className="btn-ghost" style={{ height: 36, fontSize: 12, marginTop: 4 }}><Plus size={13} />Add Requirement</button>
            </motion.div>
          </div>

          {/* Sidebar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* AI Toggle */}
            <motion.div variants={fadeInUp} className="card-glowing">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Zap size={18} color="#00D4FF" /><h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: '#E8F0FF' }}>AI Interview</h3></div>
                <AIBadge />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: aiEnabled ? 20 : 0 }}>
                <p style={{ fontSize: 13, color: '#8BA3C7' }}>Enable AI Video Interview</p>
                <button type="button" onClick={() => setValue('aiEnabled', !aiEnabled)} style={{
                  width: 48, height: 26, borderRadius: 13, border: 'none', cursor: 'pointer', position: 'relative',
                  background: aiEnabled ? 'rgba(0,212,255,0.30)' : 'rgba(255,255,255,0.10)', transition: 'background 200ms',
                }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: '50%', position: 'absolute', top: 3,
                    left: aiEnabled ? 25 : 3, transition: 'left 200ms',
                    background: aiEnabled ? '#00D4FF' : '#3D5A80',
                  }} />
                </button>
              </div>
              {aiEnabled && (
                <>
                  <p style={{ fontSize: 11, color: '#3D5A80', marginBottom: 12 }}>SCORING WEIGHTS (must total 100%)</p>
                  {[
                    { label: 'NLP Analysis', field: 'nlpWeight' as const, color: '#00D4FF' },
                    { label: 'Emotion AI', field: 'emotionWeight' as const, color: '#818CF8' },
                    { label: 'Voice Analysis', field: 'voiceWeight' as const, color: '#2563EB' },
                  ].map(w => (
                    <div key={w.field} style={{ marginBottom: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontSize: 12, color: '#8BA3C7' }}>{w.label}</span>
                        <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: w.color }}>{watch(w.field)}%</span>
                      </div>
                      <input {...register(w.field, { valueAsNumber: true })} type="range" min={5} max={70} step={5} className="slider-dark" style={{ accentColor: w.color }} />
                    </div>
                  ))}
                  <div style={{ padding: '10px 14px', borderRadius: 8, background: totalWeight === 100 ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)', border: `1px solid ${totalWeight === 100 ? 'rgba(16,185,129,0.20)' : 'rgba(239,68,68,0.20)'}` }}>
                    <p style={{ fontSize: 12, fontFamily: '"JetBrains Mono",monospace', color: totalWeight === 100 ? '#10B981' : '#EF4444', textAlign: 'center' }}>Total: {totalWeight}% {totalWeight === 100 ? '✓' : '(must be 100%)'}</p>
                  </div>
                </>
              )}
            </motion.div>

            {/* Submit */}
            <motion.div variants={fadeInUp} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="submit" className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center' }} disabled={submitting}>
                {submitting ? 'Saving Changes...' : (<><Save size={16} /> Save Changes</>)}
              </button>
              <button type="button" onClick={() => navigate('/hr/jobs')} className="btn-ghost" style={{ width: '100%', justifyContent: 'center', height: 44 }}>Cancel</button>
            </motion.div>

            {/* Info */}
            <motion.div variants={fadeInUp} style={{ padding: '12px 16px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.12)', borderRadius: 10 }}>
              <p style={{ fontSize: 12, color: '#8BA3C7', lineHeight: 1.6 }}>
                <strong style={{ color: '#F59E0B' }}>Note:</strong> Changes to AI weights will only affect new interviews. Existing scores will not be recalculated.
              </p>
            </motion.div>
          </div>
        </div>
      </form>
    </motion.div>
  );
}
