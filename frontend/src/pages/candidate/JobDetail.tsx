// src/pages/candidate/JobDetail.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Clock, DollarSign, Users, CheckCircle, Zap, ArrowLeft, Share2, BookmarkPlus } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';

import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { Modal } from '../../components/ui/Modal';
import { jobsApi } from '../../api/jobs.api';
import { formatDate, formatSalary } from '../../utils/formatters';
import toast from 'react-hot-toast';
import type { Job } from '../../types';

const MOCK_JOBS: Record<string, Job> = {
  'j1': {
    id:'j1', title:'Senior React Developer', company:'NexaTech Solutions', location:'Lahore, Pakistan',
    type:'Full-time', salaryMin:150000, salaryMax:250000, currency:'PKR',
    skills:['React','TypeScript','Node.js','GraphQL','Redux','Jest'],
    description:`We are looking for a Senior React Developer to join our growing engineering team. You will be responsible for building high-performance, scalable web applications that serve millions of users.\n\nYou'll work closely with our design and backend teams to deliver exceptional user experiences. This role offers significant growth opportunities and the chance to influence our technical direction.`,
    requirements:['5+ years of React experience','Strong TypeScript skills','Experience with REST APIs & GraphQL','Team player with excellent communication','Bachelor\'s degree in Computer Science or equivalent'],
    aiEnabled:true, status:'active',
    deadline: new Date(Date.now()+14*86400000).toISOString(),
    createdAt: new Date(Date.now()-2*86400000).toISOString(),
    applicantsCount:45, questionsCount:5, nlpWeight:50, emotionWeight:25, voiceWeight:25,
  },
  'j2': {
    id:'j2', title:'Full Stack Engineer', company:'ByteWave Inc', location:'Remote',
    type:'Remote', salaryMin:120000, salaryMax:200000, currency:'PKR',
    skills:['Vue.js','Python','PostgreSQL','Docker','AWS'],
    description:`Join our remote team as a Full Stack Engineer. You will work across the stack to build and maintain robust web applications. \n\nWe value autonomy and a strong engineering culture. You will have the opportunity to architect new features from scratch.`,
    requirements:['3+ years full stack experience','Proficiency in Vue.js and Python','Experience with relational databases','Self-motivated and comfortable working remotely'],
    aiEnabled:true, status:'active',
    deadline: new Date(Date.now()+7*86400000).toISOString(),
    createdAt: new Date(Date.now()-3*86400000).toISOString(),
    applicantsCount:32, questionsCount:4, nlpWeight:40, emotionWeight:30, voiceWeight:30,
  },
  'j3': {
    id:'j3', title:'Backend Node.js Developer', company:'Apex Labs', location:'Karachi, Pakistan',
    type:'Full-time', salaryMin:100000, salaryMax:180000, currency:'PKR',
    skills:['Node.js','MongoDB','AWS','Express','Microservices'],
    description:`We are searching for a dedicated Backend Developer to scale our backend infrastructure. You will design and implement microservices that handle high throughput.\n\nOptimization and security are top priorities for this role.`,
    requirements:['3+ years of Node.js experience','Strong knowledge of NoSQL databases','Familiarity with cloud platforms (AWS/GCP)','Experience designing RESTful APIs'],
    aiEnabled:false, status:'active',
    deadline: new Date(Date.now()+21*86400000).toISOString(),
    createdAt: new Date(Date.now()-5*86400000).toISOString(),
    applicantsCount:28, questionsCount:6, nlpWeight:60, emotionWeight:20, voiceWeight:20,
  },
  'j4': {
    id:'j4', title:'Mobile App Developer', company:'CloudMind', location:'Islamabad, Pakistan',
    type:'Full-time', salaryMin:90000, salaryMax:160000, currency:'PKR',
    skills:['React Native','Flutter','iOS','Android','Firebase'],
    description:`Build the next generation of our mobile applications. You will work closely with product managers and designers to create seamless mobile experiences.\n\nWe are looking for someone who is passionate about mobile UI/UX and performance.`,
    requirements:['2+ years of mobile development','Experience with React Native or Flutter','Published at least one app on App Store / Play Store','Understanding of mobile design guidelines'],
    aiEnabled:true, status:'active',
    deadline: new Date(Date.now()+10*86400000).toISOString(),
    createdAt: new Date(Date.now()-86400000).toISOString(),
    applicantsCount:19, questionsCount:5, nlpWeight:50, emotionWeight:25, voiceWeight:25,
  },
  'j5': {
    id:'j5', title:'DevOps Engineer', company:'PixelFlow', location:'Remote',
    type:'Contract', salaryMin:200000, salaryMax:350000, currency:'PKR',
    skills:['Docker','Kubernetes','CI/CD','Terraform','Linux'],
    description:`Own our infrastructure and deployment pipelines. You will be responsible for ensuring our systems are highly available and scalable.\n\nAutomation is key. You will help us transition to a fully automated CI/CD workflow.`,
    requirements:['4+ years in DevOps or SRE','Deep understanding of Kubernetes','Experience with Infrastructure as Code','Strong Linux administration skills'],
    aiEnabled:true, status:'active',
    deadline: new Date(Date.now()+30*86400000).toISOString(),
    createdAt: new Date(Date.now()-7*86400000).toISOString(),
    applicantsCount:12, questionsCount:4, nlpWeight:45, emotionWeight:25, voiceWeight:30,
  },
  'j6': {
    id:'j6', title:'UI/UX Designer', company:'DataNest', location:'Lahore, Pakistan',
    type:'Part-time', salaryMin:60000, salaryMax:100000, currency:'PKR',
    skills:['Figma','Adobe XD','CSS','Prototyping','User Research'],
    description:`Design stunning interfaces that simplify complex data. You will lead the design of our new analytics dashboard.\n\nWe value user-centric design and expect you to conduct research to validate your concepts.`,
    requirements:['Strong portfolio of web/mobile designs','Proficiency in Figma','Understanding of HTML/CSS is a plus','Excellent visual design skills'],
    aiEnabled:false, status:'active',
    deadline: new Date(Date.now()+5*86400000).toISOString(),
    createdAt: new Date(Date.now()-10*86400000).toISOString(),
    applicantsCount:67, questionsCount:3, nlpWeight:55, emotionWeight:20, voiceWeight:25,
  }
};

export default function JobDetail() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job|null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    jobsApi.detail(id!).then(r => setJob(r.data)).catch(() => setJob(MOCK_JOBS[id!] || MOCK_JOBS['j1'])).finally(() => setLoading(false));
  }, [id]);

  const handleApply = async () => {
    setApplying(true);
    try {
      await jobsApi.apply(id!);
      setApplied(true);
      setShowModal(false);
      toast.success('Application submitted successfully!');
    } catch {
      toast.error('Failed to submit application. Please try again.');
    } finally {
      setApplying(false);
    }
  };

  if (loading) return <div style={{ display:'flex',flexDirection:'column',gap:16 }}><LoadingSkeleton variant="card" height={200}/><LoadingSkeleton variant="card" height={300}/></div>;
  if (!job) return null;

  const daysLeft = Math.ceil((new Date(job.deadline).getTime()-Date.now())/86400000);

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Back */}
      <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
        <button onClick={() => navigate('/candidate/jobs')} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'#8BA3C7',fontSize:14,cursor:'pointer',padding:0 }}>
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
                    <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:22,fontWeight:700,color:'#E8F0FF' }}>{job.title}</h1>
                    {job.aiEnabled && <AIBadge/>}
                  </div>
                  <p style={{ fontSize:15,color:'#8BA3C7' }}>{job.company}</p>
                </div>
              </div>
              <div style={{ display:'flex',gap:8 }}>
                <button className="btn-icon" style={{ width:40,height:40 }}><Share2 size={16}/></button>
                <button className="btn-icon" style={{ width:40,height:40 }}><BookmarkPlus size={16}/></button>
              </div>
            </div>
            <div style={{ display:'flex',flexWrap:'wrap',gap:20,marginBottom:20 }}>
              {[
                { icon:MapPin,    text:job.location },
                { icon:DollarSign,text:formatSalary(job.salaryMin,job.salaryMax,job.currency) },
                { icon:Clock,     text:`Closes in ${daysLeft} days` },
                { icon:Users,     text:`${job.applicantsCount} applicants` },
              ].map(m => (
                <div key={m.text} style={{ display:'flex',alignItems:'center',gap:6,fontSize:14,color:'#8BA3C7' }}>
                  <m.icon size={15} color="#3D5A80"/>{m.text}
                </div>
              ))}
            </div>
            <div style={{ display:'flex',flexWrap:'wrap',gap:8 }}>
              {job.skills.map(s => (
                <span key={s} style={{ padding:'5px 14px',background:'rgba(37,99,235,0.10)',border:'1px solid rgba(37,99,235,0.20)',borderRadius:20,fontSize:12,color:'#60A5FA',fontWeight:500 }}>{s}</span>
              ))}
            </div>
          </motion.div>

          {/* Description */}
          <motion.div variants={fadeInUp} className="card">
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:600,color:'#E8F0FF',marginBottom:16 }}>About This Role</h2>
            <p style={{ color:'#8BA3C7',fontSize:14,lineHeight:1.8,whiteSpace:'pre-line' }}>{job.description}</p>
          </motion.div>

          {/* Requirements */}
          <motion.div variants={fadeInUp} className="card">
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:600,color:'#E8F0FF',marginBottom:16 }}>Requirements</h2>
            <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
              {job.requirements.map((r,i) => (
                <div key={i} style={{ display:'flex',alignItems:'flex-start',gap:10 }}>
                  <CheckCircle size={16} color="#10B981" style={{ flexShrink:0,marginTop:2 }}/>
                  <p style={{ fontSize:14,color:'#8BA3C7',lineHeight:1.6 }}>{r}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* AI Interview Info */}
          {job.aiEnabled && (
            <motion.div variants={fadeInUp} className="ai-insight">
              <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:10 }}>
                <Zap size={18} color="#00D4FF"/>
                <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>AI Interview Process</h3>
              </div>
              <p style={{ fontSize:13,color:'#8BA3C7',lineHeight:1.7 }}>
                This position uses RecruitaX AI interviews. You'll answer {job.questionsCount} questions via video.
                Your response will be evaluated across NLP ({job.nlpWeight}%), Emotion ({job.emotionWeight}%), and Voice ({job.voiceWeight}%) dimensions.
              </p>
            </motion.div>
          )}
        </div>

        {/* Sidebar */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card-glowing">
            <div style={{ marginBottom:20,paddingBottom:16,borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
              <p style={{ fontSize:12,color:'#3D5A80',marginBottom:4 }}>SALARY RANGE</p>
              <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:22,fontWeight:600,color:'#E8F0FF' }}>{formatSalary(job.salaryMin,job.salaryMax,job.currency)}</p>
              <p style={{ fontSize:12,color:'#3D5A80' }}>per month</p>
            </div>
            {applied ? (
              <div style={{ textAlign:'center',padding:'12px 0' }}>
                <CheckCircle size={32} color="#10B981" style={{ marginBottom:8 }}/>
                <p style={{ fontSize:14,color:'#10B981',fontWeight:600 }}>Application Submitted!</p>
              </div>
            ) : (
              <button onClick={() => setShowModal(true)} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center' }}>
                Apply Now <ArrowLeft size={16} style={{ transform:'rotate(180deg)' }}/>
              </button>
            )}
            <div style={{ marginTop:16,display:'flex',flexDirection:'column',gap:8 }}>
              {[['Job Type',job.type],['Deadline',formatDate(job.deadline)],['Questions',`${job.questionsCount} video questions`],['Posted',formatDate(job.createdAt)]].map(([k,v]) => (
                <div key={k} style={{ display:'flex',justifyContent:'space-between',fontSize:13 }}>
                  <span style={{ color:'#3D5A80' }}>{k}</span>
                  <span style={{ color:'#8BA3C7',fontWeight:500 }}>{v}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Apply Confirmation Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Confirm Application">
        <p style={{ color:'#8BA3C7',fontSize:14,marginBottom:20,lineHeight:1.7 }}>
          You're applying for <strong style={{ color:'#E8F0FF' }}>{job.title}</strong> at <strong style={{ color:'#E8F0FF' }}>{job.company}</strong>.
          {job.aiEnabled && ' An AI video interview will be required as part of this application.'}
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
