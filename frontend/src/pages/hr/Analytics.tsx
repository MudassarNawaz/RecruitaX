// src/pages/hr/Analytics.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart2, TrendingUp, Users, Zap } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, RadarChart, PolarGrid, PolarAngleAxis, Radar, PieChart, Pie, Cell } from 'recharts';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { AIBadge } from '../../components/shared/AIBadge';

const MOCK_TREND = [
  { month:'Jan', interviews:28, shortlisted:8  },
  { month:'Feb', interviews:35, shortlisted:12 },
  { month:'Mar', interviews:42, shortlisted:14 },
  { month:'Apr', interviews:38, shortlisted:10 },
  { month:'May', interviews:55, shortlisted:18 },
  { month:'Jun', interviews:62, shortlisted:22 },
];
const MOCK_SCORES = [
  { range:'0-50', count:12 }, { range:'51-60', count:18 },
  { range:'61-70', count:28 }, { range:'71-80', count:35 },
  { range:'81-90', count:24 }, { range:'91-100', count:9 },
];
const MOCK_RADAR = [
  { subject:'NLP',   A:82 }, { subject:'Emotion', A:74 },
  { subject:'Voice', A:78 }, { subject:'Clarity',  A:80 },
  { subject:'Pace',  A:71 },
];
const MOCK_EMOTION = [
  { name:'Confident',       value:45, color:'#10B981' },
  { name:'Neutral',         value:28, color:'#00D4FF' },
  { name:'Slightly Nervous',value:18, color:'#F59E0B' },
  { name:'Nervous',         value:9,  color:'#EF4444' },
];

const tooltipStyle = { background:'#111E30',border:'1px solid rgba(255,255,255,0.08)',borderRadius:8,color:'#E8F0FF',fontSize:12 };

export default function Analytics() {
  const [loading, setLoading] = useState(true);
  useEffect(() => { setTimeout(()=>setLoading(false),700); }, []);

  const kpis = [
    { label:'Total Interviews', value:'284',  icon:Users,      accent:'#2563EB' },
    { label:'Shortlist Rate',   value:'32%',  icon:TrendingUp, accent:'#10B981' },
    { label:'Avg AI Score',     value:'74',   icon:BarChart2,  accent:'#00D4FF' },
    { label:'AI-Enabled Jobs',  value:'78%',  icon:Zap,        accent:'#818CF8' },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>HR Analytics</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>AI-powered insights on your recruitment pipeline</p>
        </div>
        <AIBadge label="AI Insights"/>
      </motion.div>

      {/* KPIs */}
      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24 }}>
        {kpis.map(k => (
          <div key={k.label} className="card" style={{ borderLeft:`3px solid ${k.accent}40`,padding:'20px 24px' }}>
            <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12 }}>
              <p className="kpi-label">{k.label}</p>
              <div style={{ width:36,height:36,borderRadius:10,background:`${k.accent}15`,border:`1px solid ${k.accent}25`,display:'flex',alignItems:'center',justifyContent:'center' }}>
                <k.icon size={17} color={k.accent}/>
              </div>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:32,fontWeight:600,color:k.accent,lineHeight:1 }}>{k.value}</p>
          </div>
        ))}
      </motion.div>

      {/* Charts Row 1 */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginBottom:20 }}>
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Interview Trend</h3>
          {loading ? <LoadingSkeleton variant="card" height={200}/> : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={MOCK_TREND}>
                <defs>
                  <linearGradient id="intGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#2563EB" stopOpacity={0.3}/><stop offset="95%" stopColor="#2563EB" stopOpacity={0}/></linearGradient>
                  <linearGradient id="shGrad"  x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/><stop offset="95%" stopColor="#10B981" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false}/>
                <XAxis dataKey="month" tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={tooltipStyle}/>
                <Area type="monotone" dataKey="interviews" stroke="#2563EB" strokeWidth={2} fill="url(#intGrad)" name="Interviews"/>
                <Area type="monotone" dataKey="shortlisted" stroke="#10B981" strokeWidth={2} fill="url(#shGrad)" name="Shortlisted"/>
              </AreaChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Score Distribution</h3>
          {loading ? <LoadingSkeleton variant="card" height={200}/> : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={MOCK_SCORES} barCategoryGap="35%">
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false}/>
                <XAxis dataKey="range" tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fill:'#3D5A80',fontSize:11 }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={tooltipStyle}/>
                <Bar dataKey="count" fill="#00D4FF" opacity={0.8} radius={[4,4,0,0]} name="Candidates"/>
              </BarChart>
            </ResponsiveContainer>
          )}
        </motion.div>
      </div>

      {/* Charts Row 2 */}
      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:20 }}>
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Avg Modality Scores</h3>
          {loading ? <LoadingSkeleton variant="card" height={220}/> : (
            <ResponsiveContainer width="100%" height={220}>
              <RadarChart data={MOCK_RADAR}>
                <PolarGrid stroke="rgba(255,255,255,0.06)"/>
                <PolarAngleAxis dataKey="subject" tick={{ fill:'#8BA3C7',fontSize:12 }}/>
                <Radar name="Avg Score" dataKey="A" stroke="#818CF8" fill="#818CF8" fillOpacity={0.15} strokeWidth={2}/>
                <Tooltip contentStyle={tooltipStyle}/>
              </RadarChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Emotion Distribution</h3>
          {loading ? <LoadingSkeleton variant="card" height={220}/> : (
            <div style={{ display:'flex',alignItems:'center',gap:24 }}>
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={MOCK_EMOTION} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    {MOCK_EMOTION.map((e,i) => <Cell key={i} fill={e.color}/>)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle}/>
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex:1,display:'flex',flexDirection:'column',gap:10 }}>
                {MOCK_EMOTION.map(e => (
                  <div key={e.name} style={{ display:'flex',alignItems:'center',gap:8 }}>
                    <div style={{ width:10,height:10,borderRadius:'50%',background:e.color,flexShrink:0 }}/>
                    <span style={{ fontSize:12,color:'#8BA3C7',flex:1 }}>{e.name}</span>
                    <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:e.color }}>{e.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
