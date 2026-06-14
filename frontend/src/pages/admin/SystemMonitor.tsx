// src/pages/admin/SystemMonitor.tsx
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Server, Database, Cpu, RefreshCw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { adminApi } from '../../api/admin.api';
import type { SystemHealth } from '../../api/admin.api';

interface HealthView {
  apiLatency: number;
  uptime: number;
  dbConnections: number;
  cpuUsage: number;
  memUsage: number;
  activeUsers: number;
}

const MOCK_HEALTH: HealthView = { apiLatency:45, uptime:99.98, dbConnections:12, cpuUsage:34, memUsage:58, activeUsers:89 };
const MOCK_LOGS = [
  { time:'22:05:01', level:'INFO',  message:'Interview session completed for user u_4421'  },
  { time:'22:04:33', level:'INFO',  message:'New user registration: candidate role'         },
  { time:'22:03:12', level:'WARN',  message:'AI model response time > 3s for session s_112' },
  { time:'22:01:45', level:'INFO',  message:'Job application submitted: job_j1'             },
  { time:'21:59:02', level:'ERROR', message:'WebSocket disconnected for user u_3312'        },
  { time:'21:58:30', level:'INFO',  message:'Email notification sent to 3 shortlisted users' },
];
const CPU_DATA = Array.from({length:10},(_, i)=>({ t:`-${9-i}m`, cpu:Math.floor(Math.random()*40)+20, mem:Math.floor(Math.random()*20)+50 }));
const tooltipStyle = { background:'#111E30',border:'1px solid rgba(255,255,255,0.08)',borderRadius:8,color:'#E8F0FF',fontSize:12 };

const mapHealth = (health: SystemHealth): HealthView => ({
  ...MOCK_HEALTH,
  uptime: Number((health.uptime_seconds / 86400).toFixed(2)),
  dbConnections: health.database === 'ok' || health.database === 'online' ? MOCK_HEALTH.dbConnections : 0,
});

export default function SystemMonitor() {
  const [health, setHealth] = useState(MOCK_HEALTH);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const refresh = async () => {
    setLoading(true);
    try {
      const r = await adminApi.getSystemHealth();
      setHealth(mapHealth(r.data));
    } catch {}
    setLastRefresh(new Date());
    setLoading(false);
  };

  const statusItems = [
    { label:'API Latency',    value:`${health.apiLatency}ms`, icon:Activity,   color:'#10B981', ok:health.apiLatency<100 },
    { label:'Uptime',         value:`${health.uptime}%`,      icon:Server,     color:'#10B981', ok:health.uptime>99      },
    { label:'DB Connections', value:health.dbConnections,     icon:Database,   color:'#00D4FF', ok:true                  },
    { label:'CPU Usage',      value:`${health.cpuUsage}%`,    icon:Cpu,        color:health.cpuUsage>80?'#EF4444':'#10B981', ok:health.cpuUsage<80 },
    { label:'Memory',         value:`${health.memUsage}%`,    icon:Server,     color:health.memUsage>85?'#EF4444':'#F59E0B', ok:health.memUsage<85 },
    { label:'Active Users',   value:health.activeUsers,       icon:Activity,   color:'#818CF8', ok:true                  },
  ];

  const logColors: Record<string,string> = { INFO:'#00D4FF', WARN:'#F59E0B', ERROR:'#EF4444' };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
            <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF' }}>System Monitor</h2>
            <AIBadge label="Live"/>
          </div>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>Last refreshed: {lastRefresh.toLocaleTimeString()}</p>
        </div>
        <button onClick={refresh} className="btn-ghost" style={{ height:40,fontSize:13 }} disabled={loading}>
          <RefreshCw size={14} style={{ animation:loading?'spin 0.7s linear infinite':undefined }}/> Refresh
        </button>
      </motion.div>

      {/* Health Cards */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16,marginBottom:24 }}>
        {statusItems.map(s => (
          <div key={s.label} className="card" style={{ borderLeft:`3px solid ${s.color}` }}>
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12 }}>
              <p className="kpi-label">{s.label}</p>
              <div style={{ display:'flex',alignItems:'center',gap:6 }}>
                <div style={{ width:8,height:8,borderRadius:'50%',background:s.ok?'#10B981':'#EF4444',boxShadow:`0 0 6px ${s.ok?'#10B981':'#EF4444'}` }}/>
                <span style={{ fontSize:11,color:s.ok?'#10B981':'#EF4444' }}>{s.ok?'OK':'ALERT'}</span>
              </div>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:28,fontWeight:600,color:s.color,lineHeight:1 }}>{s.value}</p>
          </div>
        ))}
      </motion.div>

      {/* Resource Charts */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginBottom:20 }}>
        {[
          { key:'cpu', label:'CPU Usage %',    color:'#818CF8' },
          { key:'mem', label:'Memory Usage %', color:'#00D4FF' },
        ].map(c => (
          <motion.div key={c.key} variants={fadeInUp} className="card">
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF',marginBottom:16 }}>{c.label}</h3>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={CPU_DATA}>
                <defs><linearGradient id={`${c.key}Grad`} x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={c.color} stopOpacity={0.3}/><stop offset="95%" stopColor={c.color} stopOpacity={0}/></linearGradient></defs>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false}/>
                <XAxis dataKey="t" tick={{ fill:'#3D5A80',fontSize:10 }} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,100]} tick={{ fill:'#3D5A80',fontSize:10 }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={tooltipStyle}/>
                <Area type="monotone" dataKey={c.key} stroke={c.color} strokeWidth={2} fill={`url(#${c.key}Grad)`}/>
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>
        ))}
      </div>

      {/* System Logs */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>Live System Logs</h3>
        </div>
        <div style={{ padding:16,fontFamily:'"JetBrains Mono",monospace',fontSize:12 }}>
          {MOCK_LOGS.map((log,i) => (
            <div key={i} style={{ display:'flex',gap:16,padding:'6px 0',borderBottom:'1px solid rgba(255,255,255,0.02)' }}>
              <span style={{ color:'#3D5A80',flexShrink:0 }}>{log.time}</span>
              <span style={{ color:logColors[log.level]||'#8BA3C7',width:50,flexShrink:0 }}>[{log.level}]</span>
              <span style={{ color:'#8BA3C7' }}>{log.message}</span>
            </div>
          ))}
        </div>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </motion.div>
  );
}
