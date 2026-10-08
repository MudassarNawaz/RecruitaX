// src/pages/admin/Dashboard.tsx
//
// All metrics and registration history are sourced from the admin dashboard API.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Users, Briefcase, Video, Activity, ArrowRight, Shield, AlertTriangle, KeyRound } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { staggerContainer, fadeInUp, cardHover } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { adminApi } from '../../api/admin.api';
import { ROUTES } from '../../constants/routes';
import type { AdminDashboardStats } from '../../api/admin.api';
import { authApi } from '../../api/auth.api';
import { useAuthStore } from '../../store/authStore';
import { Modal } from '../../components/ui/Modal';
import toast from 'react-hot-toast';

const tooltipStyle = { background:'var(--elevated)',border:'1px solid rgba(var(--neutral-rgb),0.08)',borderRadius:8,color:'var(--text-primary)',fontSize:12 };

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const logout = useAuthStore(state => state.logout);

  useEffect(() => {
    adminApi.getDashboard()
      .then(({ data }) => { setStats(data); setError(null); })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Could not load the admin dashboard.');
        setStats(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const kpis = [
    { label:'Total Users',      value: stats?.total_users ?? '—',             icon:Users,    accent:'var(--interactive)' },
    { label:'Active Jobs',      value: stats?.total_jobs ?? '—',              icon:Briefcase,accent:'var(--cyan)' },
    { label:'Interviews Today', value: stats?.interviews_today ?? '—',        icon:Video,    accent:'var(--violet)' },
    { label:'Completed Interviews', value: stats?.completed_interviews ?? '—', icon:Activity, accent:'var(--success)' },
  ];

  const changePassword = async () => {
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      toast.error('New password needs 8+ characters, an uppercase letter, and a number.');
      return;
    }
    setChangingPassword(true);
    try {
      const { data } = await authApi.changePassword(currentPassword, newPassword);
      toast.success(data.message);
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
            <Shield size={22} color="var(--violet)"/>
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)' }}>Admin Dashboard</h2>
          </div>
          <p style={{ color:'var(--text-secondary)',fontSize:14 }}>Full platform control & monitoring</p>
        </div>
        <div style={{ display:'flex',gap:8 }}>
          <button onClick={() => { setCurrentPassword(''); setNewPassword(''); setPasswordOpen(true); }} className="btn-ghost" style={{ height:38,fontSize:13 }}><KeyRound size={14}/>Change Password</button>
          <button onClick={() => navigate('/admin/users')} className="btn-ghost" style={{ height:38,fontSize:13 }}>Manage Users</button>
          <button onClick={() => navigate(ROUTES.ADMIN_MONITOR)} className="btn-primary" style={{ height:38,fontSize:13 }}>System Monitor</button>
        </div>
      </motion.div>

      {error && !loading && (
        <motion.div variants={fadeInUp} style={{ marginBottom: 24 }}>
          <EmptyState icon={AlertTriangle} title="Dashboard unavailable" description={error} />
        </motion.div>
      )}

      {/* KPI */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24 }}>
        {loading ? [1,2,3,4].map(i => <LoadingSkeleton key={i} variant="card" height={110}/>) : kpis.map(k => (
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

      {/* Main Grid */}
      <div style={{ display:'grid',gridTemplateColumns:'2fr 1fr',gap:20 }}>
        {/* Chart */}
        <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
          <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)' }}>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>User Activity Trend</h3>
            <p style={{ fontSize:12,color:'var(--text-muted)',marginTop:4 }}>Registrations over the last 7 days</p>
          </div>
          <div style={{ padding:'20px 16px 16px 0' }}>
            {loading ? <LoadingSkeleton variant="card" height={200}/> : stats && (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={stats.user_trend}>
                  <defs>
                    <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--interactive)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--interactive)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--neutral-rgb),0.04)"/>
                  <XAxis dataKey="day" stroke="var(--text-muted)" style={{ fontSize:11 }}/>
                  <YAxis stroke="var(--text-muted)" style={{ fontSize:11 }}/>
                  <Tooltip contentStyle={tooltipStyle}/>
                  <Area type="monotone" dataKey="users" stroke="var(--interactive)" fillOpacity={1} fill="url(#colorUsers)"/>
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Quick Stats */}
        <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
          <div style={{ padding:'18px 20px',borderBottom:'1px solid rgba(var(--neutral-rgb),0.04)' }}>
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Quick Actions</h3>
          </div>
          {loading ? <div style={{ padding:20 }}><LoadingSkeleton variant="text" count={4}/></div> : (
            <div style={{ padding:16,display:'flex',flexDirection:'column',gap:10 }}>
              <button onClick={() => navigate('/admin/users')} className="btn-ghost" style={{ width:'100%',justifyContent:'space-between',height:40 }}>
                Manage Users <ArrowRight size={14}/>
              </button>
              <button onClick={() => navigate('/admin/companies')} className="btn-ghost" style={{ width:'100%',justifyContent:'space-between',height:40 }}>
                Companies <ArrowRight size={14}/>
              </button>
              <button onClick={() => navigate('/admin/questions')} className="btn-ghost" style={{ width:'100%',justifyContent:'space-between',height:40 }}>
                Question Bank <ArrowRight size={14}/>
              </button>
              <button onClick={() => navigate('/admin/ai-settings')} className="btn-ghost" style={{ width:'100%',justifyContent:'space-between',height:40 }}>
                AI Settings <ArrowRight size={14}/>
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Platform Stats */}
      {!loading && stats && (
        <motion.div variants={fadeInUp} className="card" style={{ marginTop:20 }}>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)',marginBottom:16 }}>Platform Overview</h3>
          <div style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:20 }}>
            <div>
              <p style={{ fontSize:11,color:'var(--text-muted)',marginBottom:4 }}>ACTIVE CANDIDATES</p>
              <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'var(--cyan)' }}>{stats.active_candidates}</p>
            </div>
            <div>
              <p style={{ fontSize:11,color:'var(--text-muted)',marginBottom:4 }}>ACTIVE HR MANAGERS</p>
              <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'var(--violet)' }}>{stats.active_hr_managers}</p>
            </div>
            <div>
              <p style={{ fontSize:11,color:'var(--text-muted)',marginBottom:4 }}>COMPLETED INTERVIEWS</p>
              <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'var(--success)' }}>{stats.completed_interviews}</p>
            </div>
          </div>
        </motion.div>
      )}
      <Modal isOpen={passwordOpen} onClose={() => !changingPassword && setPasswordOpen(false)} title="Change administrator password">
        <p style={{ color:'var(--text-secondary)',fontSize:13,lineHeight:1.7,marginBottom:18 }}>Use your current password once, then set a new password. You will be signed out from all devices.</p>
        <label style={{ display:'block',fontSize:12,color:'var(--text-secondary)',fontWeight:500,marginBottom:6 }}>CURRENT PASSWORD</label>
        <input value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} type="password" autoComplete="current-password" className="input-dark" style={{ marginBottom:14 }} />
        <label style={{ display:'block',fontSize:12,color:'var(--text-secondary)',fontWeight:500,marginBottom:6 }}>NEW PASSWORD</label>
        <input value={newPassword} onChange={event => setNewPassword(event.target.value)} type="password" autoComplete="new-password" placeholder="At least 8 characters, uppercase letter and number" className="input-dark" style={{ marginBottom:20 }} />
        <div style={{ display:'flex',gap:12 }}>
          <button type="button" onClick={() => setPasswordOpen(false)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }} disabled={changingPassword}>Cancel</button>
          <button type="button" onClick={changePassword} className="btn-primary" style={{ flex:1,justifyContent:'center' }} disabled={changingPassword}>{changingPassword ? 'Changing…' : 'Change Password'}</button>
        </div>
      </Modal>
    </motion.div>
  );
}
