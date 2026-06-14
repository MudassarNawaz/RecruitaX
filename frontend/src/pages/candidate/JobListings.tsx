// src/pages/candidate/JobListings.tsx
import { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, Clock, DollarSign, Briefcase, Filter, Zap, ArrowRight, ChevronDown } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { jobsApi } from '../../api/jobs.api';
import { formatDate, formatSalary } from '../../utils/formatters';
import type { Job } from '../../types';

const MOCK_JOBS: Job[] = [
  { id:'j1', title:'Senior React Developer', company:'NexaTech Solutions', companyLogo:'', location:'Lahore, Pakistan', type:'Full-time', salaryMin:150000, salaryMax:250000, currency:'PKR', skills:['React','TypeScript','Node.js'], description:'Build world-class UIs.', requirements:[], aiEnabled:true, status:'active', deadline: new Date(Date.now()+14*86400000).toISOString(), createdAt: new Date(Date.now()-2*86400000).toISOString(), applicantsCount:45, questionsCount:5, nlpWeight:50, emotionWeight:25, voiceWeight:25 },
  { id:'j2', title:'Full Stack Engineer', company:'ByteWave Inc', companyLogo:'', location:'Remote', type:'Remote', salaryMin:120000, salaryMax:200000, currency:'PKR', skills:['Vue.js','Python','PostgreSQL'], description:'Join our remote team.', requirements:[], aiEnabled:true, status:'active', deadline: new Date(Date.now()+7*86400000).toISOString(), createdAt: new Date(Date.now()-3*86400000).toISOString(), applicantsCount:32, questionsCount:4, nlpWeight:40, emotionWeight:30, voiceWeight:30 },
  { id:'j3', title:'Backend Node.js Developer', company:'Apex Labs', companyLogo:'', location:'Karachi, Pakistan', type:'Full-time', salaryMin:100000, salaryMax:180000, currency:'PKR', skills:['Node.js','MongoDB','AWS'], description:'Scale our backend.', requirements:[], aiEnabled:false, status:'active', deadline: new Date(Date.now()+21*86400000).toISOString(), createdAt: new Date(Date.now()-5*86400000).toISOString(), applicantsCount:28, questionsCount:6, nlpWeight:60, emotionWeight:20, voiceWeight:20 },
  { id:'j4', title:'Mobile App Developer', company:'CloudMind', companyLogo:'', location:'Islamabad, Pakistan', type:'Full-time', salaryMin:90000, salaryMax:160000, currency:'PKR', skills:['React Native','Flutter','iOS'], description:'Build mobile apps.', requirements:[], aiEnabled:true, status:'active', deadline: new Date(Date.now()+10*86400000).toISOString(), createdAt: new Date(Date.now()-86400000).toISOString(), applicantsCount:19, questionsCount:5, nlpWeight:50, emotionWeight:25, voiceWeight:25 },
  { id:'j5', title:'DevOps Engineer', company:'PixelFlow', companyLogo:'', location:'Remote', type:'Contract', salaryMin:200000, salaryMax:350000, currency:'PKR', skills:['Docker','Kubernetes','CI/CD'], description:'Own our infrastructure.', requirements:[], aiEnabled:true, status:'active', deadline: new Date(Date.now()+30*86400000).toISOString(), createdAt: new Date(Date.now()-7*86400000).toISOString(), applicantsCount:12, questionsCount:4, nlpWeight:45, emotionWeight:25, voiceWeight:30 },
  { id:'j6', title:'UI/UX Designer', company:'DataNest', companyLogo:'', location:'Lahore, Pakistan', type:'Part-time', salaryMin:60000, salaryMax:100000, currency:'PKR', skills:['Figma','Adobe XD','CSS'], description:'Design stunning interfaces.', requirements:[], aiEnabled:false, status:'active', deadline: new Date(Date.now()+5*86400000).toISOString(), createdAt: new Date(Date.now()-10*86400000).toISOString(), applicantsCount:67, questionsCount:3, nlpWeight:55, emotionWeight:20, voiceWeight:25 },
];

const JOB_TYPES = ['All Types','Full-time','Remote','Part-time','Contract'];

export default function JobListings() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All Types');
  const [aiOnly, setAiOnly] = useState(false);

  useEffect(() => {
    jobsApi.list().then(r => setJobs(r.data.data)).catch(() => setJobs(MOCK_JOBS)).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => jobs.filter(j => {
    const matchSearch = j.title.toLowerCase().includes(search.toLowerCase()) || j.company.toLowerCase().includes(search.toLowerCase()) || j.location.toLowerCase().includes(search.toLowerCase());
    const matchType = typeFilter === 'All Types' || j.type === typeFilter;
    const matchAI = !aiOnly || j.aiEnabled;
    return matchSearch && matchType && matchAI;
  }), [jobs, search, typeFilter, aiOnly]);

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      {/* Header */}
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif', fontSize:26, fontWeight:700, color:'#E8F0FF', marginBottom:4 }}>Job Listings</h2>
        <p style={{ color:'#8BA3C7', fontSize:14 }}>{filtered.length} opportunities available</p>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'16px 20px', marginBottom:24, display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
        <div style={{ position:'relative', flex:1, minWidth:240 }}>
          <Search size={15} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search jobs, companies..." className="input-dark" style={{ paddingLeft:36 }}/>
        </div>
        <div style={{ position:'relative' }}>
          <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)} className="select-dark" style={{ width:160,paddingRight:32 }}>
            {JOB_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <ChevronDown size={13} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
        </div>
        <button onClick={() => setAiOnly(!aiOnly)} className={aiOnly ? 'btn-primary' : 'btn-ghost'} style={{ height:44, fontSize:13, whiteSpace:'nowrap' }}>
          <Zap size={14}/> AI Interviews Only
        </button>
        <button className="btn-icon" title="More filters" style={{ width:44,height:44,borderRadius:10 }}><Filter size={16}/></button>
      </motion.div>

      {/* Job Cards Grid */}
      {loading ? (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
          {[1,2,3,4].map(i => <LoadingSkeleton key={i} variant="card" height={200}/>)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Briefcase} title="No jobs found" description="Try adjusting your search filters."/>
      ) : (
        <motion.div variants={staggerContainer} style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
          {filtered.map(job => (
            <motion.div key={job.id} variants={fadeInUp} whileHover={{ y:-3, borderColor:'rgba(0,212,255,0.20)' }}
              className="card" style={{ cursor:'pointer', borderColor:'rgba(255,255,255,0.06)', transition:'all 200ms' }}
              onClick={() => navigate(`/candidate/jobs/${job.id}`)}
            >
              {/* Card header */}
              <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:14 }}>
                <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                  <CompanyLogo name={job.company} size={44}/>
                  <div>
                    <p style={{ fontFamily:'"Sora",sans-serif', fontSize:15, fontWeight:600, color:'#E8F0FF', marginBottom:2 }}>{job.title}</p>
                    <p style={{ fontSize:13, color:'#8BA3C7' }}>{job.company}</p>
                  </div>
                </div>
                <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6 }}>
                  {job.aiEnabled && <AIBadge label="AI Interview"/>}
                  <Badge variant={job.type === 'Remote' ? 'ai' : 'muted'}>{job.type}</Badge>
                </div>
              </div>

              {/* Meta info */}
              <div style={{ display:'flex', flexWrap:'wrap', gap:14, marginBottom:14 }}>
                {[
                  { icon:MapPin,    text: job.location },
                  { icon:DollarSign,text: formatSalary(job.salaryMin, job.salaryMax, job.currency) },
                  { icon:Clock,     text: `Closes ${formatDate(job.deadline)}` },
                ].map(m => (
                  <div key={m.text} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'#8BA3C7' }}>
                    <m.icon size={13} color="#3D5A80"/>{m.text}
                  </div>
                ))}
              </div>

              {/* Skills */}
              <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:16 }}>
                {job.skills.slice(0,4).map(s => (
                  <span key={s} style={{ padding:'3px 10px', background:'rgba(37,99,235,0.10)', border:'1px solid rgba(37,99,235,0.20)', borderRadius:20, fontSize:11, color:'#60A5FA', fontWeight:500 }}>{s}</span>
                ))}
                {job.skills.length > 4 && <span style={{ padding:'3px 10px', background:'rgba(255,255,255,0.04)', borderRadius:20, fontSize:11, color:'#3D5A80' }}>+{job.skills.length-4}</span>}
              </div>

              {/* Footer */}
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', paddingTop:14, borderTop:'1px solid rgba(255,255,255,0.04)' }}>
                <span style={{ fontSize:12, color:'#3D5A80' }}>{job.applicantsCount} applicants</span>
                <button onClick={e=>{e.stopPropagation(); navigate(`/candidate/jobs/${job.id}`)}} className="btn-primary" style={{ height:34, fontSize:12, padding:'0 14px' }}>
                  View Job <ArrowRight size={13}/>
                </button>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
