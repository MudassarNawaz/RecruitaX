// src/pages/candidate/JobListings.tsx
//
// Real openings only. This page used to fall back to six invented jobs whose
// ids ('j1'…'j6') matched nothing in the database, so clicking one led to a
// detail page that also had to invent itself, and Apply could never work.
import { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, Clock, DollarSign, Briefcase, Zap, ArrowRight, ChevronDown, AlertTriangle, CheckCircle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { jobsApi } from '../../api/jobs.api';
import { formatDate, formatSalary } from '../../utils/formatters';
import type { Job } from '../../types';

const JOB_TYPES = ['All Types','Full-time','Remote','Part-time','Contract'];

export default function JobListings() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All Types');
  const [aiOnly, setAiOnly] = useState(false);

  useEffect(() => {
    // pageSize is generous because filtering and search are done client-side.
    jobsApi.list({ pageSize: 100 })
      .then(({ data }) => { setJobs(data.data); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Could not load job listings.');
        setJobs([]);
      })
      .finally(() => setLoading(false));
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
        <h2 style={{ fontFamily:'"Sora",sans-serif', fontSize:26, fontWeight:700, color:'var(--text-primary)', marginBottom:4 }}>Job Listings</h2>
        <p style={{ color:'var(--text-secondary)', fontSize:14 }}>
          {loading ? 'Loading…' : `${filtered.length} opportunit${filtered.length === 1 ? 'y' : 'ies'} available`}
        </p>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'16px 20px', marginBottom:24, display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
        <div style={{ position:'relative', flex:1, minWidth:240 }}>
          <Search size={15} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search jobs, companies..." className="input-dark" style={{ paddingLeft:36 }}/>
        </div>
        <div style={{ position:'relative' }}>
          <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)} className="select-dark" style={{ width:160,paddingRight:32 }}>
            {JOB_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <ChevronDown size={13} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
        </div>
        <button onClick={() => setAiOnly(!aiOnly)} className={aiOnly ? 'btn-primary' : 'btn-ghost'} style={{ height:44, fontSize:13, whiteSpace:'nowrap' }}>
          <Zap size={14}/> AI Interviews Only
        </button>
      </motion.div>

      {/* Job Cards Grid */}
      {loading ? (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
          {[1,2,3,4].map(i => <LoadingSkeleton key={i} variant="card" height={200}/>)}
        </div>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Job listings unavailable" description={error}/>
      ) : jobs.length === 0 ? (
        <EmptyState icon={Briefcase} title="No open positions" description="No jobs have been posted yet. Check back soon."/>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Briefcase} title="No jobs found" description="Try adjusting your search filters."/>
      ) : (
        <motion.div variants={staggerContainer} style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
          {filtered.map(job => (
            <motion.div key={job.id} variants={fadeInUp} whileHover={{ y:-3, borderColor:'rgba(0,212,255,0.20)' }}
              className="card" style={{ cursor:'pointer', borderColor:'rgba(var(--neutral-rgb),0.06)', transition:'all 200ms' }}
              onClick={() => navigate(`/candidate/jobs/${job.id}`)}
            >
              {/* Card header */}
              <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:14 }}>
                <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                  <CompanyLogo name={job.company} size={44}/>
                  <div>
                    <p style={{ fontFamily:'"Sora",sans-serif', fontSize:15, fontWeight:600, color:'var(--text-primary)', marginBottom:2 }}>{job.title}</p>
                    <p style={{ fontSize:13, color:'var(--text-secondary)' }}>{job.company}</p>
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
                  { icon:Clock,     text: job.deadline ? `Closes ${formatDate(job.deadline)}` : 'No deadline' },
                ].map(m => (
                  <div key={m.text} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'var(--text-secondary)' }}>
                    <m.icon size={13} color="var(--text-muted)"/>{m.text}
                  </div>
                ))}
              </div>

              {/* Skills */}
              <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:16 }}>
                {job.skills.slice(0,4).map(s => (
                  <span key={s} style={{ padding:'3px 10px', background:'rgba(37,99,235,0.10)', border:'1px solid rgba(37,99,235,0.20)', borderRadius:20, fontSize:11, color:'var(--nav-active)', fontWeight:500 }}>{s}</span>
                ))}
                {job.skills.length > 4 && <span style={{ padding:'3px 10px', background:'rgba(var(--neutral-rgb),0.04)', borderRadius:20, fontSize:11, color:'var(--text-muted)' }}>+{job.skills.length-4}</span>}
              </div>

              {/* Footer */}
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', paddingTop:14, borderTop:'1px solid rgba(var(--neutral-rgb),0.04)' }}>
                <span style={{ fontSize:12, color:'var(--text-muted)' }}>{job.applicantsCount} applicant{job.applicantsCount === 1 ? '' : 's'}</span>
                {/* hasApplied comes from the candidate's own application row, so the
                    card never invites a second application that would be a no-op. */}
                {job.hasApplied ? (
                  <span style={{ display:'flex',alignItems:'center',gap:5,fontSize:12,color:'var(--success)',fontWeight:500 }}>
                    <CheckCircle size={13}/> Applied
                  </span>
                ) : (
                  <button onClick={e=>{e.stopPropagation(); navigate(`/candidate/jobs/${job.id}`)}} className="btn-primary" style={{ height:34, fontSize:12, padding:'0 14px' }}>
                    View Job <ArrowRight size={13}/>
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
