// src/pages/admin/Companies.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, Search, CheckCircle, XCircle, Clock } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { CompanyLogo } from '../../components/shared/CompanyLogo';
import { adminApi } from '../../api/admin.api';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

interface CompanyRow {
  id: string;
  name: string;
  industry: string;
  hrCount: number;
  jobsCount: number;
  status: string;
  createdAt: string;
}

export default function Companies() {
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading]    = useState(true);
  const [error, setError]        = useState<string | null>(null);
  const [search, setSearch]      = useState('');

  useEffect(() => {
    adminApi.getCompanies()
      .then(({ data }) => {
        const rows = (data as { items?: CompanyRow[] }).items ?? [];
        setCompanies(rows);
        setError(null);
      })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Failed to load companies.');
        setCompanies([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = companies.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.industry.toLowerCase().includes(search.toLowerCase()));

  const handleApprove = async (id: string) => {
    try {
      await adminApi.approveCompany(id);
      setCompanies(cs => cs.map(c => c.id===id ? {...c,status:'approved'} : c));
      toast.success('Company approved');
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not approve company.');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await adminApi.rejectCompany(id,'Does not meet requirements');
      setCompanies(cs => cs.map(c => c.id===id ? {...c,status:'rejected'} : c));
      toast('Company rejected', { icon:'ℹ️' });
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not reject company.');
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>Companies</h2>
        <p style={{ color:'var(--text-secondary)',fontSize:14 }}>{companies.length} companies registered on the platform</p>
      </motion.div>

      <motion.div variants={fadeInUp} style={{ position:'relative',maxWidth:400,marginBottom:20 }}>
        <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search companies..." className="input-dark" style={{ paddingLeft:36 }}/>
      </motion.div>

      {loading ? <div style={{ display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:16 }}>{[1,2,3,4].map(i=><LoadingSkeleton key={i} variant="card" height={140}/>)}</div>
        : error ? <EmptyState icon={Building2} title="Failed to load companies" description={error}/>
        : filtered.length===0 ? <EmptyState icon={Building2} title="No companies found" description="No companies match your search."/>
        : (
          <motion.div variants={staggerContainer} style={{ display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:16 }}>
            {filtered.map(co => (
              <motion.div key={co.id} variants={fadeInUp} className="card">
                <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:14 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:12 }}>
                    <CompanyLogo name={co.name} size={44}/>
                    <div>
                      <p style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'var(--text-primary)',marginBottom:2 }}>{co.name}</p>
                      <p style={{ fontSize:12,color:'var(--text-muted)' }}>{co.industry}</p>
                    </div>
                  </div>
                  <Badge variant={co.status==='approved'?'success':co.status==='pending'?'warning':'danger'}>
                    {co.status==='approved'?<><CheckCircle size={10}/>Approved</>:co.status==='pending'?<><Clock size={10}/>Pending</>:<><XCircle size={10}/>Rejected</>}
                  </Badge>
                </div>
                <div style={{ display:'flex',gap:20,marginBottom:16 }}>
                  {[['HR Managers',co.hrCount],['Active Jobs',co.jobsCount]].map(([l,v])=>(
                    <div key={l as string}>
                      <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'var(--text-primary)' }}>{v}</p>
                      <p style={{ fontSize:11,color:'var(--text-muted)' }}>{l as string}</p>
                    </div>
                  ))}
                  <div>
                    <p style={{ fontSize:12,color:'var(--text-muted)',marginBottom:2 }}>Joined</p>
                    <p style={{ fontSize:12,color:'var(--text-secondary)' }}>{formatDate(co.createdAt)}</p>
                  </div>
                </div>
                {co.status==='pending' && (
                  <div style={{ display:'flex',gap:8 }}>
                    <button onClick={()=>handleApprove(co.id)} className="btn-success" style={{ flex:1,justifyContent:'center',height:36,fontSize:12 }}><CheckCircle size={13}/>Approve</button>
                    <button onClick={()=>handleReject(co.id)} className="btn-danger" style={{ flex:1,justifyContent:'center',height:36,fontSize:12 }}><XCircle size={13}/>Reject</button>
                  </div>
                )}
              </motion.div>
            ))}
          </motion.div>
        )
      }
    </motion.div>
  );
}
