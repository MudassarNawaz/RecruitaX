// src/pages/hr/CreateJob.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FormProvider, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, MapPin, DollarSign, Calendar, Plus, X, Zap, ChevronDown, ToggleRight, ToggleLeft } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { InterviewTemplateEditor } from '../../components/ui/InterviewTemplateEditor';
import type { InterviewTemplateQuestion } from '../../components/ui/InterviewTemplateEditor';
import { interviewQuestionValueSchema, validateJobInterviewTemplate } from '../../utils/interviewTemplate';
import { jobsApi } from '../../api/jobs.api';
import toast from 'react-hot-toast';

const schema = z.object({
  title: z.string().min(3, 'Job title required'),
  description: z.string().min(10, 'Add a short job description'),
  location: z.string().min(2, 'Location required'),
  type: z.enum(['Full-time', 'Part-time', 'Contract', 'Remote']),
  salaryMin: z.number().min(0, 'Cannot be negative'),
  salaryMax: z.number().min(0, 'Cannot be negative'),
  deadline: z.string().min(1, 'Deadline required'),
  aiEnabled: z.boolean(),
  nlpWeight: z.number(),
  emotionWeight: z.number(),
  voiceWeight: z.number(),
  interviewQuestions: z.array(interviewQuestionValueSchema),
}).refine((data) => data.salaryMin <= data.salaryMax, {
  message: 'Min salary cannot exceed max salary',
  path: ['salaryMax'],
}).refine((data) => !data.aiEnabled || data.nlpWeight + data.emotionWeight + data.voiceWeight === 100, {
  message: 'AI weights must total 100%',
  path: ['voiceWeight'],
}).superRefine(validateJobInterviewTemplate);
type FormData = z.infer<typeof schema>;
type ApiErrorResponse = { detail?: string; message?: string };

const SUGGESTED_SKILLS = ['React', 'TypeScript', 'Node.js', 'Python', 'MongoDB', 'PostgreSQL', 'AWS', 'Docker', 'GraphQL', 'Vue.js', 'Angular', 'Java', 'Flutter'];

export default function CreateJob() {
  const navigate = useNavigate();
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [requirements, setRequirements] = useState<string[]>(['']);
  const [isGeneratingTemplate, setIsGeneratingTemplate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'Full-time', salaryMin: 0, salaryMax: 0, aiEnabled: true, nlpWeight: 100, emotionWeight: 0, voiceWeight: 0, interviewQuestions: [] },
  });
  const { register, handleSubmit, watch, setValue, formState: { errors } } = form;
  const interviewQuestions = watch('interviewQuestions');
  const setInterviewQuestions = (questions: InterviewTemplateQuestion[]) => setValue('interviewQuestions', questions, { shouldDirty: true, shouldValidate: true });

  const aiEnabled = watch('aiEnabled');
  const jobTitle = watch('title');
  const jobDescription = watch('description');

  const addSkill = (s: string) => {
    if (s && !skills.includes(s)) setSkills([...skills, s]);
    setSkillInput('');
  };

  const onSubmit = async (data: FormData) => {
    const cleanRequirements = requirements.map(r => r.trim()).filter(Boolean);
    setSubmitting(true);
    try {
      const payload = {
        ...data,
        skills,
        requirements: cleanRequirements,
        interviewQuestions: data.aiEnabled ? interviewQuestions : [],
      };
      await jobsApi.create(payload);
      toast.success('Job posted successfully.');
      navigate('/hr/jobs');
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: ApiErrorResponse } };
      toast.error(apiError.response?.data?.detail || apiError.response?.data?.message || 'Failed to post job. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const generateInterviewTemplate = async () => {
    if (!jobTitle?.trim() || jobTitle.trim().length < 3) {
      toast.error('Enter the job title first so RecruitaX can create relevant questions.');
      return;
    }

    setIsGeneratingTemplate(true);
    try {
      const response = await jobsApi.suggestInterviewTemplate({
        title: jobTitle,
        description: jobDescription || '',
        skills,
        requirements: requirements.map((item) => item.trim()).filter(Boolean),
      });
      setInterviewQuestions(response.data.questions);
      toast.success(`${response.data.source} ready.`);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: ApiErrorResponse } }).response?.data?.detail;
      toast.error(detail || 'Could not preview questions. They will be generated automatically when you publish.');
    } finally {
      setIsGeneratingTemplate(false);
    }
  };

  const labelStyle = { fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500, letterSpacing: '0.5px', display: 'block', marginBottom: 6 };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Create New Job</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Fill in the details to post a new job opening</p>
      </motion.div>

      <FormProvider {...form}><form onSubmit={handleSubmit(onSubmit)}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
          {/* Main */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Basic Info */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>Job Details</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={labelStyle}>JOB TITLE *</label>
                  <div style={{ position: 'relative' }}>
                    <Briefcase size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input {...register('title')} placeholder="e.g. Senior React Developer" className="input-dark" style={{ paddingLeft: 36 }} />
                  </div>
                  {errors.title && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.title.message}</p>}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>LOCATION *</label>
                    <div style={{ position: 'relative' }}>
                      <MapPin size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input {...register('location')} placeholder="e.g. Lahore or Remote" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                    {errors.location && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.location.message}</p>}
                  </div>
                  <div>
                    <label style={labelStyle}>JOB TYPE *</label>
                    <div style={{ position: 'relative' }}>
                      <select {...register('type')} className="select-dark">
                        {['Full-time', 'Part-time', 'Contract', 'Remote'].map(t => <option key={t}>{t}</option>)}
                      </select>
                      <ChevronDown size={13} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>MIN SALARY (PKR)</label>
                    <div style={{ position: 'relative' }}>
                      <DollarSign size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input {...register('salaryMin', { valueAsNumber: true })} type="number" placeholder="50000" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                    {errors.salaryMin && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.salaryMin.message}</p>}
                  </div>
                  <div>
                    <label style={labelStyle}>MAX SALARY (PKR)</label>
                    <div style={{ position: 'relative' }}>
                      <DollarSign size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input {...register('salaryMax', { valueAsNumber: true })} type="number" placeholder="100000" className="input-dark" style={{ paddingLeft: 36 }} />
                    </div>
                    {errors.salaryMax && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.salaryMax.message}</p>}
                  </div>
                  <div>
                    <label style={labelStyle}>DEADLINE *</label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input {...register('deadline')} type="date" className="input-dark" style={{ paddingLeft: 36, colorScheme: 'inherit' }} />
                    </div>
                    {errors.deadline && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.deadline.message}</p>}
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>JOB DESCRIPTION *</label>
                  <textarea {...register('description')} className="textarea-dark" rows={5} placeholder="Describe the role, responsibilities, and what makes it exciting..." />
                  {errors.description && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{errors.description.message}</p>}
                </div>
              </div>
            </motion.div>

            {/* Skills */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16 }}>Skills <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>(optional)</span></h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addSkill(skillInput))} placeholder="Type a skill and press Enter" className="input-dark" style={{ flex: 1 }} />
                <button type="button" onClick={() => addSkill(skillInput)} className="btn-primary" style={{ height: 44 }}><Plus size={16} /></button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {skills.map(s => (
                  <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', background: 'rgba(37,99,235,0.15)', border: '1px solid rgba(37,99,235,0.30)', borderRadius: 20, fontSize: 12, color: 'var(--nav-active)' }}>
                    {s}<button type="button" onClick={() => setSkills(sk => sk.filter(x => x !== s))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex', alignItems: 'center' }}><X size={12} /></button>
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>SUGGESTED:</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SUGGESTED_SKILLS.filter(s => !skills.includes(s)).map(s => (
                  <button key={s} type="button" onClick={() => addSkill(s)} style={{ padding: '4px 12px', background: 'rgba(var(--neutral-rgb),0.04)', border: '1px solid rgba(var(--neutral-rgb),0.06)', borderRadius: 20, fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>+{s}</button>
                ))}
              </div>
            </motion.div>

            {/* Requirements */}
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16 }}>Requirements <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>(optional)</span></h3>
              {requirements.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input value={r} onChange={e => { const n = [...requirements]; n[i] = e.target.value; setRequirements(n); }} placeholder={`Requirement ${i + 1}`} className="input-dark" style={{ flex: 1 }} />
                  {requirements.length > 1 && <button type="button" onClick={() => setRequirements(rr => rr.filter((_, j) => j !== i))} className="btn-icon"><X size={14} /></button>}
                </div>
              ))}
              <button type="button" onClick={() => setRequirements([...requirements, ''])} className="btn-ghost" style={{ height: 36, fontSize: 12, marginTop: 4 }}><Plus size={13} />Add Requirement</button>
            </motion.div>

            {aiEnabled && (
              <motion.div variants={fadeInUp}>
                <InterviewTemplateEditor
                  questions={interviewQuestions}
                  onGenerate={generateInterviewTemplate}
                  isGenerating={isGeneratingTemplate}
                  disabled={submitting}
                />
              </motion.div>
            )}
          </div>

          {/* Sidebar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* AI Toggle */}
            <motion.div variants={fadeInUp} className="card-glowing">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Zap size={18} color="var(--cyan)" /><h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>AI Interview</h3></div>
                <AIBadge />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: aiEnabled ? 20 : 0 }}>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Enable AI Video Interview</p>
                <button type="button" onClick={() => setValue('aiEnabled', !aiEnabled)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: aiEnabled ? 'var(--cyan)' : 'var(--text-muted)', transition: 'color 200ms' }}>
                  {aiEnabled ? <ToggleRight size={32} /> : <ToggleLeft size={32} />}
                </button>
              </div>
              {aiEnabled && (
                <>
                  <input {...register('nlpWeight', { valueAsNumber: true })} type="hidden" />
                  <input {...register('emotionWeight', { valueAsNumber: true })} type="hidden" />
                  <input {...register('voiceWeight', { valueAsNumber: true })} type="hidden" />
                  <div style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(0,212,255,0.06)', border: '1px solid rgba(0,212,255,0.18)' }}>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>Questions and answer-content analysis are configured automatically for this job. HR keeps the final hiring decision.</p>
                  </div>
                </>
              )}
            </motion.div>

            {/* Submit */}
            <motion.div variants={fadeInUp} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="submit" className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center' }} disabled={submitting || isGeneratingTemplate}>
                {submitting ? 'Publishing...' : 'Publish Job'}
              </button>
              <button type="button" onClick={() => navigate('/hr/jobs')} className="btn-ghost" style={{ width: '100%', justifyContent: 'center', height: 44 }}>Cancel</button>
            </motion.div>
          </div>
        </div>
      </form></FormProvider>
    </motion.div>
  );
}
