// src/pages/candidate/MyApplications.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { FileText, ArrowRight, Search, AlertTriangle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { StatusDot } from '../../components/shared/StatusDot';
import { candidateApi } from '../../api/candidate.api';
import type { MyApplication } from '../../api/candidate.api';
import { formatDate } from '../../utils/formatters';
import { getScoreColor } from '../../utils/scoreHelpers';

const statusConfig: Record<string, { label:string; variant:'success'|'warning'|'danger'|'ai'|'muted'; dot:'green'|'cyan'|'amber'|'red'|'muted' }> = {
  pending:             { label:'Applied',     variant:'muted',   dot:'muted' },
  under_review:        { label:'In Review',   variant:'warning', dot:'amber' },
  interview_scheduled: { label:'Scheduled',   variant:'ai',      dot:'cyan'  },
  shortlisted:         { label:'Shortlisted', variant:'success', dot:'green' },
  selected:            { label:'Selected',    variant:'success', dot:'green' },
  rejected:            { label:'Rejected',    variant:'danger',  dot:'red'   },
};

const FILTERS = ['All','Applied','In Review','Scheduled','Shortlisted','Selected','Rejected'];

/** An interview can be joined only while it has not been completed. */
const isJoinable = (app: MyApplication): boolean =>
  app.interview_id !== null && app.interview_status !== 'completed' && app.interview_status !== 'cancelled';

export default function MyApplications() {
  const navigate = useNavigate();
  const [apps, setApps] = useState<MyApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  useEffect(() => {
    candidateApi.getApplications({ size: 100 })
      .then(({ data }) => { setApps(data.items); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        // No invented rows: an application list a candidate can act on must be real.
        setError(err.response?.data?.detail || 'Could not load your applications.');
        setApps([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = apps.filter(a => {
    const term = search.toLowerCase();
    const matchSearch = a.job_title.toLowerCase().includes(term) || a.company.toLowerCase().includes(term);
    const matchFilter = filter === 'All' || statusConfig[a.status]?.label === filter;
    return matchSearch && matchFilter;
  });

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>My Applications</h2>
        <p style={{ color:'var(--text-secondary)',fontSize:14 }}>
          {loading ? 'Loading…' : `${apps.length} total application${apps.length === 1 ? '' : 's'}`}
        </p>
      </motion.div>

      {/* Filters Bar */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'14px 20px',marginBottom:20,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' }}>
        <div style={{ position:'relative',flex:1,minWidth:220 }}>
          <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search applications..." className="input-dark" style={{ paddingLeft:34,height:38,fontSize:13 }}/>
        </div>
        <div style={{ display:'flex',gap:6,flexWrap:'wrap' }}>
          {FILTERS.map(f => (
            <button key={f} onClick={()=>setFilter(f)} style={{
              padding:'6px 14px', borderRadius:20, border:'1px solid', fontSize:12, fontWeight:500, cursor:'pointer',
              background: filter===f ? 'rgba(37,99,235,0.15)':'transparent',
              borderColor: filter===f ? 'rgba(37,99,235,0.40)':'rgba(var(--neutral-rgb),0.06)',
              color: filter===f ? 'var(--nav-active)':'var(--text-muted)',
            }}>{f}</button>
          ))}
        </div>
      </motion.div>

      {/* Table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={5}/></div>
          : error ? <div style={{ padding:24 }}><EmptyState icon={AlertTriangle} title="Applications unavailable" description={error}/></div>
          : apps.length === 0 ? <EmptyState icon={FileText} title="No applications yet" description="Browse open roles and apply to get started."/>
          : filtered.length === 0 ? <EmptyState icon={FileText} title="No applications found" description="Try adjusting your filters."/>
          : (
            <div style={{ overflowX:'auto' }}>
              <table style={{ width:'100%',borderCollapse:'collapse',minWidth:820 }}>
                <thead>
                  <tr style={{ borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)' }}>
                    {['POSITION','COMPANY','STATUS','AI SCORE','APPLIED','ACTION'].map(h => <th key={h} className="table-header-cell">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(app => {
                    const sc = statusConfig[app.status] || statusConfig.pending;
                    return (
                      <tr key={app.id} className="table-row">
                        <td className="table-cell">
                          <p style={{ fontWeight:500,fontSize:14,color:'var(--text-primary)' }}>{app.job_title}</p>
                          <p style={{ fontSize:11,color:'var(--text-muted)' }}>{app.location} · {app.type}</p>
                        </td>
                        <td className="table-cell">
                          <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                            <CompanyLogo name={app.company} size={28}/>
                            <span style={{ fontSize:13,color:'var(--text-secondary)' }}>{app.company}</span>
                          </div>
                        </td>
                        <td className="table-cell">
                          <Badge variant={sc.variant}><StatusDot color={sc.dot}/>&nbsp;{sc.label}</Badge>
                        </td>
                        <td className="table-cell">
                          {app.score !== null
                            ? (
                              <>
                                <span style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,fontSize:15,color:getScoreColor(app.score) }}>{app.score}</span>
                                {app.confidence_label && (
                                  <p style={{ fontSize:10,color:app.confidence_label === 'Confident' ? 'var(--success)' : 'var(--warning)',marginTop:2 }}>{app.confidence_label}</p>
                                )}
                              </>
                            )
                            : <span style={{ color:'var(--text-muted)',fontSize:13 }}>
                                {app.interview_status === 'completed' ? 'AI analysing…' : 'Pending'}
                              </span>
                          }
                        </td>
                        <td className="table-cell" style={{ color:'var(--text-secondary)',fontSize:13 }}>{formatDate(app.applied_at)}</td>
                        <td className="table-cell">
                          {app.interview_id && (
                            <button
                              onClick={() => isJoinable(app)
                                ? navigate(`/candidate/interview/live/${app.interview_id}`)
                                : navigate(`/candidate/interview/${app.interview_id}/feedback`)
                              }
                              className={isJoinable(app) ? 'btn-primary' : 'btn-ghost'}
                              style={{ height:34,fontSize:12,padding:'0 12px' }}
                            >
                              {isJoinable(app) ? 'Join' : 'Results'} <ArrowRight size={12}/>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </motion.div>
    </motion.div>
  );
}
