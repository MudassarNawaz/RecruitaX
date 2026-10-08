// src/pages/candidate/JobDetail.tsx
//
// The MOCK_JOBS record this page used to fall back to meant a failed request
// silently rendered a different company's job than the one in the URL, with an
// Apply button that posted to a job id the backend had never heard of.
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Clock, DollarSign, Users, CheckCircle, Zap, ArrowLeft, ArrowRight, AlertTriangle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { Modal } from '../../components/ui/Modal';
import { jobsApi } from '../../api/jobs.api';
import { formatDate, formatSalary } from '../../utils/formatters';
import toast from 'react-hot-toast';
import type { Job } from '../../types';

export default function JobDetail() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [showModal, setShowModal] = useState(false);
  // Seeded from the server on load so a returning candidate sees their real
  // state, then flipped locally once this session's application succeeds.
  const [applied, setApplied] = useState(false);
  const [interviewId, setInterviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    jobsApi.detail(id)
      .then(({ data }) => {
        setJob(data);
        setApplied(data.hasApplied === true);
        setInterviewId(data.myInterviewId);
        setError(null);
      })
      .catch((err: { response?: { status?: number; data?: { detail?: string } } }) => {
        setError(err.response?.status === 404
          ? 'This job no longer exists or has been closed.'
          : err.response?.data?.detail || 'Could not load this job.');
        setJob(null);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleApply = async () => {
    if (!id) return;
    setApplying(true);
    try {
      const { data } = await jobsApi.apply(id);
      setApplied(true);
      setInterviewId(data.interview_id);
      setShowModal(false);
      toast.success(data.already_applied ? data.message : 'Application submitted successfully!');
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Failed to submit application. Please try again.');
    } finally {
      setApplying(false);
    }
  };

  if (loading) return <div style={{ display:'flex',flexDirection:'column',gap:16 }}><LoadingSkeleton variant="card" height={200}/><LoadingSkeleton variant="card" height={300}/></div>;

  if (error || !job) return (
    <div>
      <button onClick={() => navigate('/candidate/jobs')} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'var(--text-secondary)',fontSize:14,cursor:'pointer',padding:0,marginBottom:24 }}>
        <ArrowLeft size={16}/> Back to Jobs
      </button>
      <EmptyState icon={AlertTriangle} title="Job unavailable" description={error || 'Could not load this job.'}/>
    </div>
  );

  const daysLeft = job.deadline
    ? Math.ceil((new Date(job.deadline).getTime()-Date.now())/86400000)
    : null;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Back */}
      <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
        <button onClick={() => navigate('/candidate/jobs')} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'var(--text-secondary)',fontSize:14,cursor:'pointer',padding:0 }}>
          <ArrowLeft size={16}/> Back to Jobs
        </button>
      </motion.div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:24 }}>
        {/* Main */}
        <div style={{ display:'flex',flexDirection:'column',gap:20 }}>
          {/* Header Card */}
          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:20 }}>
              <div style={{ display:'flex',alignItems:'center',gap:16 }}>
                <CompanyLogo name={job.company} size={56}/>
                <div>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
                    <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:22,fontWeight:700,color:'var(--text-primary)' }}>{job.title}</h1>
                    {job.aiEnabled && <AIBadge/>}
                  </div>
                  <p style={{ fontSize:15,color:'var(--text-secondary)' }}>{job.company}</p>
                </div>
              </div>
            </div>
            <div style={{ display:'flex',flexWrap:'wrap',gap:20,marginBottom:20 }}>
              {[
                { icon:MapPin,    text:job.location },
                { icon:DollarSign,text:formatSalary(job.salaryMin,job.salaryMax,job.currency) },
                { icon:Clock,     text: daysLeft === null ? 'No deadline' : daysLeft > 0 ? `Closes in ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : 'Deadline passed' },
                { icon:Users,     text:`${job.applicantsCount} applicant${job.applicantsCount === 1 ? '' : 's'}` },
              ].map(m => (
                <div key={m.text} style={{ display:'flex',alignItems:'center',gap:6,fontSize:14,color:'var(--text-secondary)' }}>
                  <m.icon size={15} color="var(--text-muted)"/>{m.text}
                </div>
              ))}
            </div>
            <div style={{ display:'flex',flexWrap:'wrap',gap:8 }}>
              {job.skills.map(s => (
                <span key={s} style={{ padding:'5px 14px',background:'rgba(37,99,235,0.10)',border:'1px solid rgba(37,99,235,0.20)',borderRadius:20,fontSize:12,color:'var(--nav-active)',fontWeight:500 }}>{s}</span>
              ))}
            </div>
          </motion.div>

          {/* Description */}
          <motion.div variants={fadeInUp} className="card">
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:600,color:'var(--text-primary)',marginBottom:16 }}>About This Role</h2>
            <p style={{ color:'var(--text-secondary)',fontSize:14,lineHeight:1.8,whiteSpace:'pre-line' }}>{job.description}</p>
          </motion.div>

          {/* Requirements */}
          <motion.div variants={fadeInUp} className="card">
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:600,color:'var(--text-primary)',marginBottom:16 }}>Requirements</h2>
            <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
              {job.requirements.map((r,i) => (
                <div key={i} style={{ display:'flex',alignItems:'flex-start',gap:10 }}>
                  <CheckCircle size={16} color="var(--success)" style={{ flexShrink:0,marginTop:2 }}/>
                  <p style={{ fontSize:14,color:'var(--text-secondary)',lineHeight:1.6 }}>{r}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* AI Interview Info */}
          {job.aiEnabled && (
            <motion.div variants={fadeInUp} className="ai-insight">
              <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:10 }}>
                <Zap size={18} color="var(--cyan)"/>
                <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'var(--text-primary)' }}>AI Interview Process</h3>
              </div>
              <p style={{ fontSize:13,color:'var(--text-secondary)',lineHeight:1.7 }}>
                This position uses RecruitaX AI interviews. You'll answer {job.questionsCount} questions via video.
                Your response will be evaluated across NLP ({job.nlpWeight}%), Emotion ({job.emotionWeight}%), and Voice ({job.voiceWeight}%) dimensions.
              </p>
            </motion.div>
          )}
        </div>

        {/* Sidebar */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card-glowing">
            <div style={{ marginBottom:20,paddingBottom:16,borderBottom:'1px solid rgba(var(--neutral-rgb),0.06)' }}>
              <p style={{ fontSize:12,color:'var(--text-muted)',marginBottom:4 }}>SALARY RANGE</p>
              <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:22,fontWeight:600,color:'var(--text-primary)' }}>{formatSalary(job.salaryMin,job.salaryMax,job.currency)}</p>
              <p style={{ fontSize:12,color:'var(--text-muted)' }}>per month</p>
            </div>
            {applied ? (
              <div style={{ textAlign:'center',padding:'12px 0' }}>
                <CheckCircle size={32} color="var(--success)" style={{ marginBottom:8 }}/>
                <p style={{ fontSize:14,color:'var(--success)',fontWeight:600,marginBottom:12 }}>Application Submitted</p>
                {interviewId ? (
                  <button onClick={() => navigate(`/candidate/interview/live/${interviewId}`)} className="btn-primary" style={{ width:'100%',justifyContent:'center',height:40,fontSize:13 }}>
                    Start AI Interview <ArrowRight size={15}/>
                  </button>
                ) : (
                  <button onClick={() => navigate('/candidate/applications')} className="btn-ghost" style={{ width:'100%',justifyContent:'center',height:40,fontSize:13 }}>
                    Awaiting HR Review <ArrowRight size={15}/>
                  </button>
                )}
              </div>
            ) : job.status !== 'active' ? (
              <p style={{ fontSize:13,color:'var(--warning)',textAlign:'center',padding:'12px 0' }}>This position is no longer accepting applications.</p>
            ) : (
              <button onClick={() => setShowModal(true)} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center' }}>
                Apply Now <ArrowRight size={16}/>
              </button>
            )}
            <div style={{ marginTop:16,display:'flex',flexDirection:'column',gap:8 }}>
              {[
                ['Job Type', job.type],
                ['Deadline', job.deadline ? formatDate(job.deadline) : 'None'],
                ['Questions', job.aiEnabled ? `${job.questionsCount} video questions` : 'No AI interview'],
                ['Posted', formatDate(job.createdAt)],
              ].map(([k,v]) => (
                <div key={k} style={{ display:'flex',justifyContent:'space-between',fontSize:13 }}>
                  <span style={{ color:'var(--text-muted)' }}>{k}</span>
                  <span style={{ color:'var(--text-secondary)',fontWeight:500 }}>{v}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Apply Confirmation Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Confirm Application">
        <p style={{ color:'var(--text-secondary)',fontSize:14,marginBottom:20,lineHeight:1.7 }}>
          You're applying for <strong style={{ color:'var(--text-primary)' }}>{job.title}</strong> at <strong style={{ color:'var(--text-primary)' }}>{job.company}</strong>.
          {job.aiEnabled && ' The recruiter will review your CV and send an interview invitation if shortlisted.'}
        </p>
        <div style={{ display:'flex',gap:12 }}>
          <button onClick={() => setShowModal(false)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
          <button onClick={handleApply} className="btn-primary" style={{ flex:2,justifyContent:'center' }} disabled={applying}>
            {applying ? 'Submitting...' : 'Confirm Application'}
          </button>
        </div>
      </Modal>
    </motion.div>
  );
}
