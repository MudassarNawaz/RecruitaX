// src/pages/candidate/MyApplications.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { FileText, ArrowRight, Search } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { StatusDot } from '../../components/shared/StatusDot';
import { candidateApi } from '../../api/candidate.api';
import { formatDate } from '../../utils/formatters';
import { getScoreColor } from '../../utils/scoreHelpers';

const MOCK = [
  { id:'a1', jobId:'j1', jobTitle:'Full Stack Engineer',      company:'AlphaCore',  status:'shortlisted',        appliedAt: new Date(Date.now()-86400000).toISOString(),    score:82, interviewId:'i1' },
  { id:'a2', jobId:'j2', jobTitle:'React Developer',          company:'ByteWave',   status:'under_review',       appliedAt: new Date(Date.now()-2*86400000).toISOString(),  score:undefined, interviewId:undefined },
  { id:'a3', jobId:'j3', jobTitle:'Frontend Engineer',        company:'CloudMind',  status:'interview_scheduled',appliedAt: new Date(Date.now()-3*86400000).toISOString(),  score:undefined, interviewId:'iv-001' },
  { id:'a4', jobId:'j4', jobTitle:'UI/UX Developer',          company:'PixelFlow',  status:'pending',            appliedAt: new Date(Date.now()-5*86400000).toISOString(),  score:undefined, interviewId:undefined },
  { id:'a5', jobId:'j5', jobTitle:'Backend Node.js Developer', company:'Apex Labs', status:'rejected',           appliedAt: new Date(Date.now()-10*86400000).toISOString(), score:49, interviewId:'i2' },
];

const statusConfig: Record<string, { label:string; variant:'success'|'warning'|'danger'|'ai'|'muted'; dot:'green'|'cyan'|'amber'|'red'|'muted' }> = {
  pending:             { label:'Applied',     variant:'muted',   dot:'muted' },
  under_review:        { label:'In Review',   variant:'warning', dot:'amber' },
  interview_scheduled: { label:'Scheduled',   variant:'ai',      dot:'cyan'  },
  shortlisted:         { label:'Shortlisted', variant:'success', dot:'green' },
  rejected:            { label:'Rejected',    variant:'danger',  dot:'red'   },
};

const FILTERS = ['All','Pending','In Review','Scheduled','Shortlisted','Rejected'];

export default function MyApplications() {
  const navigate = useNavigate();
  const [apps, setApps] = useState<typeof MOCK>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  useEffect(() => {
    candidateApi.getApplications().then((r:any) => setApps(r.data)).catch(() => setApps(MOCK)).finally(() => setLoading(false));
  }, []);

  const filtered = apps.filter(a => {
    const matchSearch = a.jobTitle.toLowerCase().includes(search.toLowerCase()) || a.company.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'All' || statusConfig[a.status]?.label === filter;
    return matchSearch && matchFilter;
  });

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>My Applications</h2>
        <p style={{ color:'#8BA3C7',fontSize:14 }}>{apps.length} total applications</p>
      </motion.div>

      {/* Filters Bar */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'14px 20px',marginBottom:20,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' }}>
        <div style={{ position:'relative',flex:1,minWidth:220 }}>
          <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search applications..." className="input-dark" style={{ paddingLeft:34,height:38,fontSize:13 }}/>
        </div>
        <div style={{ display:'flex',gap:6,flexWrap:'wrap' }}>
          {FILTERS.map(f => (
            <button key={f} onClick={()=>setFilter(f)} style={{
              padding:'6px 14px', borderRadius:20, border:'1px solid', fontSize:12, fontWeight:500, cursor:'pointer',
              background: filter===f ? 'rgba(37,99,235,0.15)':'transparent',
              borderColor: filter===f ? 'rgba(37,99,235,0.40)':'rgba(255,255,255,0.06)',
              color: filter===f ? '#60A5FA':'#3D5A80',
            }}>{f}</button>
          ))}
        </div>
      </motion.div>

      {/* Table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={5}/></div>
          : filtered.length === 0 ? <EmptyState icon={FileText} title="No applications found" description="Try adjusting your filters."/>
          : (
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                  {['POSITION','COMPANY','STATUS','AI SCORE','APPLIED','ACTION'].map(h => <th key={h} className="table-header-cell">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filtered.map(app => {
                  const sc = statusConfig[app.status] || statusConfig.pending;
                  return (
                    <tr key={app.id} className="table-row">
                      <td className="table-cell">
                        <p style={{ fontWeight:500,fontSize:14,color:'#E8F0FF' }}>{app.jobTitle}</p>
                      </td>
                      <td className="table-cell">
                        <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                          <CompanyLogo name={app.company} size={28}/>
                          <span style={{ fontSize:13,color:'#8BA3C7' }}>{app.company}</span>
                        </div>
                      </td>
                      <td className="table-cell">
                        <Badge variant={sc.variant}><StatusDot color={sc.dot}/>&nbsp;{sc.label}</Badge>
                      </td>
                      <td className="table-cell">
                        {app.score !== undefined
                          ? <span style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,fontSize:15,color:getScoreColor(app.score) }}>{app.score}</span>
                          : <span style={{ color:'#3D5A80',fontSize:13 }}>Pending</span>
                        }
                      </td>
                      <td className="table-cell" style={{ color:'#8BA3C7',fontSize:13 }}>{formatDate(app.appliedAt)}</td>
                      <td className="table-cell">
                        {app.interviewId && (
                          <button
                            onClick={() => app.status==='interview_scheduled'
                              ? navigate(`/candidate/interview/live/${app.interviewId}`)
                              : navigate(`/candidate/interview/${app.interviewId}/feedback`)
                            }
                            className={app.status==='interview_scheduled' ? 'btn-primary' : 'btn-ghost'}
                            style={{ height:34,fontSize:12,padding:'0 12px' }}
                          >
                            {app.status==='interview_scheduled' ? 'Join' : 'Results'} <ArrowRight size={12}/>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        }
      </motion.div>
    </motion.div>
  );
}
