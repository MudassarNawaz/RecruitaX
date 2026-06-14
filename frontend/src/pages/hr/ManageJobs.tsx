// src/pages/hr/ManageJobs.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Edit2, BarChart2, Trash2 } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { Modal } from '../../components/ui/Modal';
import { jobsApi } from '../../api/jobs.api';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

const MOCK = [
  { id:'j1', title:'Senior React Developer',  applicants:45, status:'active',  aiEnabled:true,  deadline: new Date(Date.now()+14*86400000).toISOString(), createdAt: new Date(Date.now()-10*86400000).toISOString() },
  { id:'j2', title:'Full Stack Engineer',     applicants:32, status:'active',  aiEnabled:true,  deadline: new Date(Date.now()+7*86400000).toISOString(),  createdAt: new Date(Date.now()-8*86400000).toISOString()  },
  { id:'j3', title:'DevOps Engineer',         applicants:12, status:'active',  aiEnabled:false, deadline: new Date(Date.now()+21*86400000).toISOString(), createdAt: new Date(Date.now()-5*86400000).toISOString()  },
  { id:'j4', title:'UI/UX Designer',          applicants:67, status:'closed',  aiEnabled:false, deadline: new Date(Date.now()-2*86400000).toISOString(),  createdAt: new Date(Date.now()-20*86400000).toISOString() },
  { id:'j5', title:'Backend Node.js Dev',     applicants:28, status:'draft',   aiEnabled:true,  deadline: new Date(Date.now()+30*86400000).toISOString(), createdAt: new Date(Date.now()-2*86400000).toISOString()  },
];

export default function ManageJobs() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<typeof MOCK>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<string|null>(null);

  useEffect(() => {
    jobsApi.hrList().then((r:any) => setJobs(r.data.data)).catch(() => setJobs(MOCK)).finally(() => setLoading(false));
  }, []);

  const filtered = jobs.filter(j => j.title.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await jobsApi.delete(deleteTarget);
      setJobs(j => j.filter(x => x.id !== deleteTarget));
      toast.success('Job deleted successfully');
    } catch {
      toast.error('Failed to delete job');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>Manage Jobs</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>{jobs.length} total jobs posted</p>
        </div>
        <button onClick={() => navigate('/hr/jobs/create')} className="btn-primary" style={{ height:42 }}><Plus size={15}/>Post New Job</button>
      </motion.div>

      {/* Search */}
      <motion.div variants={fadeInUp} style={{ position:'relative', marginBottom:20, maxWidth:400 }}>
        <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search jobs..." className="input-dark" style={{ paddingLeft:36 }}/>
      </motion.div>

      {/* Table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={5}/></div>
          : filtered.length===0 ? <EmptyState icon={Plus} title="No jobs found" description="Post your first job to get started."/>
          : (
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead><tr style={{ borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                {['JOB TITLE','STATUS','APPLICANTS','DEADLINE','CREATED','ACTIONS'].map(h=><th key={h} className="table-header-cell">{h}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map(j => (
                  <tr key={j.id} className="table-row">
                    <td className="table-cell">
                      <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                        <p style={{ fontWeight:500,color:'#E8F0FF',fontSize:14 }}>{j.title}</p>
                        {j.aiEnabled && <AIBadge label="AI"/>}
                      </div>
                    </td>
                    <td className="table-cell">
                      <Badge variant={j.status==='active'?'success':j.status==='draft'?'warning':'muted'}>
                        {j.status.charAt(0).toUpperCase()+j.status.slice(1)}
                      </Badge>
                    </td>
                    <td className="table-cell"><span style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,color:'#00D4FF',fontSize:16 }}>{j.applicants}</span></td>
                    <td className="table-cell" style={{ color:'#8BA3C7',fontSize:13 }}>{formatDate(j.deadline)}</td>
                    <td className="table-cell" style={{ color:'#3D5A80',fontSize:12 }}>{formatDate(j.createdAt)}</td>
                    <td className="table-cell">
                      <div style={{ display:'flex',gap:6 }}>
                        <button onClick={()=>navigate(`/hr/jobs/${j.id}/leaderboard`)} className="btn-icon" title="Leaderboard"><BarChart2 size={14}/></button>
                        <button onClick={()=>navigate(`/hr/jobs/${j.id}/edit`)} className="btn-icon" title="Edit"><Edit2 size={14}/></button>
                        <button onClick={()=>setDeleteTarget(j.id)} className="btn-icon" title="Delete" style={{ color:'#EF4444' }}><Trash2 size={14}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      </motion.div>

      {/* Delete Confirm Modal */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Job Posting">
        <p style={{ color:'#8BA3C7',fontSize:14,marginBottom:24,lineHeight:1.7 }}>
          Are you sure you want to delete this job? All associated applications and data will be permanently removed. This action cannot be undone.
        </p>
        <div style={{ display:'flex',gap:12 }}>
          <button onClick={() => setDeleteTarget(null)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
          <button onClick={handleDelete} className="btn-danger" style={{ flex:1,justifyContent:'center' }}>Delete Job</button>
        </div>
      </Modal>
    </motion.div>
  );
}
