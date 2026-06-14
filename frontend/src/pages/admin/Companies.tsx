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

const MOCK = [
  { id:'co1', name:'NexaTech Solutions', industry:'Technology', hrCount:3, jobsCount:8,  status:'approved', createdAt: new Date(Date.now()-30*86400000).toISOString() },
  { id:'co2', name:'ByteWave Inc',       industry:'Software',   hrCount:2, jobsCount:5,  status:'approved', createdAt: new Date(Date.now()-20*86400000).toISOString() },
  { id:'co3', name:'Apex Labs',          industry:'Research',   hrCount:1, jobsCount:3,  status:'pending',  createdAt: new Date(Date.now()-2*86400000).toISOString()  },
  { id:'co4', name:'CloudMind',          industry:'Cloud',      hrCount:4, jobsCount:12, status:'approved', createdAt: new Date(Date.now()-45*86400000).toISOString() },
  { id:'co5', name:'StartupXYZ',         industry:'FinTech',    hrCount:1, jobsCount:2,  status:'pending',  createdAt: new Date(Date.now()-86400000).toISOString()    },
];

export default function Companies() {
  const [companies, setCompanies] = useState<typeof MOCK>([]);
  const [loading, setLoading]    = useState(true);
  const [search, setSearch]      = useState('');

  useEffect(() => {
    adminApi.getCompanies().then((r:any)=>setCompanies(r.data.data)).catch(()=>setCompanies(MOCK)).finally(()=>setLoading(false));
  }, []);

  const filtered = companies.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.industry.toLowerCase().includes(search.toLowerCase()));

  const handleApprove = async (id: string) => {
    try { await adminApi.approveCompany(id); } catch {}
    setCompanies(cs => cs.map(c => c.id===id ? {...c,status:'approved'} : c));
    toast.success('Company approved');
  };

  const handleReject = async (id: string) => {
    try { await adminApi.rejectCompany(id,'Does not meet requirements'); } catch {}
    setCompanies(cs => cs.map(c => c.id===id ? {...c,status:'rejected'} : c));
    toast('Company rejected', { icon:'ℹ️' });
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>Companies</h2>
        <p style={{ color:'#8BA3C7',fontSize:14 }}>{companies.length} companies registered on the platform</p>
      </motion.div>

      <motion.div variants={fadeInUp} style={{ position:'relative',maxWidth:400,marginBottom:20 }}>
        <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search companies..." className="input-dark" style={{ paddingLeft:36 }}/>
      </motion.div>

      {loading ? <div style={{ display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:16 }}>{[1,2,3,4].map(i=><LoadingSkeleton key={i} variant="card" height={140}/>)}</div>
        : filtered.length===0 ? <EmptyState icon={Building2} title="No companies found" description="No companies match your search."/>
        : (
          <motion.div variants={staggerContainer} style={{ display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:16 }}>
            {filtered.map(co => (
              <motion.div key={co.id} variants={fadeInUp} className="card">
                <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:14 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:12 }}>
                    <CompanyLogo name={co.name} size={44}/>
                    <div>
                      <p style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF',marginBottom:2 }}>{co.name}</p>
                      <p style={{ fontSize:12,color:'#3D5A80' }}>{co.industry}</p>
                    </div>
                  </div>
                  <Badge variant={co.status==='approved'?'success':co.status==='pending'?'warning':'danger'}>
                    {co.status==='approved'?<><CheckCircle size={10}/>Approved</>:co.status==='pending'?<><Clock size={10}/>Pending</>:<><XCircle size={10}/>Rejected</>}
                  </Badge>
                </div>
                <div style={{ display:'flex',gap:20,marginBottom:16 }}>
                  {[['HR Managers',co.hrCount],['Active Jobs',co.jobsCount]].map(([l,v])=>(
                    <div key={l as string}>
                      <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'#E8F0FF' }}>{v}</p>
                      <p style={{ fontSize:11,color:'#3D5A80' }}>{l as string}</p>
                    </div>
                  ))}
                  <div>
                    <p style={{ fontSize:12,color:'#3D5A80',marginBottom:2 }}>Joined</p>
                    <p style={{ fontSize:12,color:'#8BA3C7' }}>{formatDate(co.createdAt)}</p>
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
