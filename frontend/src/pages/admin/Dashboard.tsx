// src/pages/admin/Dashboard.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Users, Briefcase, Video, Activity, ArrowRight, Shield } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { staggerContainer, fadeInUp, cardHover } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Badge } from '../../components/ui/Badge';
import { StatusDot } from '../../components/shared/StatusDot';
import { adminApi } from '../../api/admin.api';
import { formatRelativeTime } from '../../utils/formatters';

const MOCK_STATS = { totalUsers:1284, activeJobs:47, interviewsToday:89, systemHealth:98 };
const MOCK_TREND = [
  { day:'Mon', users:45 },{ day:'Tue', users:62 },{ day:'Wed', users:58 },
  { day:'Thu', users:71 },{ day:'Fri', users:89 },{ day:'Sat', users:34 },{ day:'Sun', users:28 },
];
const MOCK_USERS = [
  { id:'u1', name:'Asad Asghar', email:'ali@email.com', role:'candidate', status:'active', createdAt: new Date(Date.now()-86400000).toISOString() },
  { id:'u2', name:'Mudassarh Khan', email:'sarah@hr.com',  role:'hr_manager',status:'active', createdAt: new Date(Date.now()-2*86400000).toISOString() },
  { id:'u3', name:'Omar Malik', email:'omar@email.com',role:'candidate', status:'inactive',createdAt: new Date(Date.now()-3*86400000).toISOString() },
  { id:'u4', name:'Zara Ahmed', email:'zara@hr.com',   role:'hr_manager',status:'active', createdAt: new Date(Date.now()-4*86400000).toISOString() },
];
const MOCK_ACTIVITY = [
  { text:'New user registered: Asad Asghar', time: new Date(Date.now()-1800000).toISOString(),  type:'user'      },
  { text:'Interview completed: Mudassar Nawaz', time: new Date(Date.now()-3600000).toISOString(),   type:'interview' },
  { text:'AI settings updated by Admin',   time: new Date(Date.now()-7200000).toISOString(),   type:'system'    },
  { text:'New company added: NexaTech',    time: new Date(Date.now()-14400000).toISOString(),  type:'company'   },
];

const tooltipStyle = { background:'#111E30',border:'1px solid rgba(255,255,255,0.08)',borderRadius:8,color:'#E8F0FF',fontSize:12 };

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<typeof MOCK_STATS|null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi.getDashboard().then((r:any)=>setStats(r.data)).catch(()=>setStats(MOCK_STATS)).finally(()=>setLoading(false));
  }, []);

  const kpis = [
    { label:'Total Users',      value: stats?.totalUsers ?? 0,      icon:Users,    accent:'#2563EB' },
    { label:'Active Jobs',      value: stats?.activeJobs ?? 0,       icon:Briefcase,accent:'#00D4FF' },
    { label:'Interviews Today', value: stats?.interviewsToday ?? 0, icon:Video,    accent:'#818CF8' },
    { label:'System Health',    value: `${stats?.systemHealth ?? 0}%`, icon:Activity, accent:'#10B981' },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
            <Shield size={22} color="#818CF8"/>
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF' }}>Admin Dashboard</h2>
          </div>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>Full platform control & monitoring</p>
        </div>
        <div style={{ display:'flex',gap:8 }}>
          <button onClick={()=>navigate('/admin/users')} className="btn-ghost" style={{ height:40,fontSize:13 }}><Users size={14}/>Manage Users</button>
          <button onClick={()=>navigate('/admin/monitor')} className="btn-primary" style={{ height:40,fontSize:13 }}><Activity size={14}/>System Monitor</button>
        </div>
      </motion.div>

      {/* KPIs */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24 }}>
        {loading ? [1,2,3,4].map(i=><LoadingSkeleton key={i} variant="card" height={110}/>) : kpis.map(k => (
          <motion.div key={k.label} variants={cardHover} initial="rest" whileHover="hover" className="card" style={{ borderLeft:`3px solid ${k.accent}40`,padding:'20px 24px' }}>
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12 }}>
              <p className="kpi-label">{k.label}</p>
              <div style={{ width:36,height:36,borderRadius:10,background:`${k.accent}15`,border:`1px solid ${k.accent}25`,display:'flex',alignItems:'center',justifyContent:'center' }}>
                <k.icon size={17} color={k.accent}/>
              </div>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:32,fontWeight:600,color:k.accent,lineHeight:1 }}>{k.value}</p>
          </motion.div>
        ))}
      </motion.div>

      {/* Chart + Activity */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 360px',gap:20,marginBottom:20 }}>
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Daily Active Users</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={MOCK_TREND}>
              <defs><linearGradient id="userGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#818CF8" stopOpacity={0.3}/><stop offset="95%" stopColor="#818CF8" stopOpacity={0}/></linearGradient></defs>
              <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false}/>
              <XAxis dataKey="day" tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
              <Tooltip contentStyle={tooltipStyle}/>
              <Area type="monotone" dataKey="users" stroke="#818CF8" strokeWidth={2} fill="url(#userGrad)" name="Active Users"/>
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
          <div style={{ padding:'18px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF' }}>Recent Activity</h3>
          </div>
          {MOCK_ACTIVITY.map((a,i) => (
            <div key={i} style={{ padding:'12px 20px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',gap:10 }}>
              <div style={{ width:8,height:8,borderRadius:'50%',background:a.type==='user'?'#00D4FF':a.type==='interview'?'#10B981':a.type==='company'?'#818CF8':'#F59E0B',flexShrink:0 }}/>
              <p style={{ fontSize:12,color:'#8BA3C7',flex:1 }}>{a.text}</p>
              <span style={{ fontSize:11,color:'#3D5A80',flexShrink:0 }}>{formatRelativeTime(a.time)}</span>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Recent Users */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Recent Users</h3>
          <button onClick={()=>navigate('/admin/users')} style={{ background:'none',border:'none',color:'#00D4FF',fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',gap:4 }}>
            View all<ArrowRight size={13}/>
          </button>
        </div>
        <table style={{ width:'100%',borderCollapse:'collapse' }}>
          <thead><tr><th className="table-header-cell">USER</th><th className="table-header-cell">ROLE</th><th className="table-header-cell">STATUS</th><th className="table-header-cell">JOINED</th></tr></thead>
          <tbody>
            {MOCK_USERS.map(u => (
              <tr key={u.id} className="table-row" onClick={()=>navigate('/admin/users')} style={{ cursor:'pointer' }}>
                <td className="table-cell">
                  <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                    <div style={{ width:34,height:34,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#818CF8)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:12,fontWeight:700,color:'#fff' }}>
                      {u.name.split(' ').map(n=>n[0]).join('')}
                    </div>
                    <div><p style={{ fontWeight:500,color:'#E8F0FF',fontSize:14 }}>{u.name}</p><p style={{ fontSize:11,color:'#3D5A80' }}>{u.email}</p></div>
                  </div>
                </td>
                <td className="table-cell">
                  <Badge variant={u.role==='admin'?'danger':u.role==='hr_manager'?'ai':'muted'}>
                    {u.role==='hr_manager'?'HR Manager':u.role.charAt(0).toUpperCase()+u.role.slice(1)}
                  </Badge>
                </td>
                <td className="table-cell">
                  <div style={{ display:'flex',alignItems:'center',gap:6 }}>
                    <StatusDot color={u.status==='active'?'green':'muted'} pulse={u.status==='active'}/>
                    <span style={{ fontSize:13,color:'#8BA3C7' }}>{u.status.charAt(0).toUpperCase()+u.status.slice(1)}</span>
                  </div>
                </td>
                <td className="table-cell" style={{ color:'#3D5A80',fontSize:12 }}>{formatRelativeTime(u.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </motion.div>
  );
}
