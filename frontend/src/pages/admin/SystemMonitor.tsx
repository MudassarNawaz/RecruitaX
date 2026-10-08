// The monitor displays only measurements this backend actually collects. It
// never fabricates CPU graphs, Redis/Celery status, or uptime measurements.
import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Server, Database, Cpu, RefreshCw, AlertTriangle, MemoryStick } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { adminApi } from '../../api/admin.api';
import type { SystemHealth } from '../../api/admin.api';

export default function SystemMonitor() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await adminApi.getSystemHealth();
      setHealth(data);
      setLastRefresh(new Date());
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(detail || 'Could not reach the health endpoint.');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const dbOnline = health?.database === 'connected';
  const cards = [
    { label: 'Database', value: health ? (dbOnline ? 'Connected' : 'Disconnected') : '—', icon: Database, color: dbOnline ? 'var(--success)' : 'var(--danger)' },
    { label: 'API uptime', value: health ? `${Math.floor(health.uptime_seconds / 3600)}h ${Math.floor((health.uptime_seconds % 3600) / 60)}m` : '—', icon: Server, color: 'var(--cyan)' },
    { label: 'Process memory (RSS)', value: health ? `${health.process_memory_rss_mb} MB` : '—', icon: MemoryStick, color: 'var(--violet)' },
    { label: 'Heap in use', value: health ? `${health.heap_used_mb} MB` : '—', icon: Cpu, color: 'var(--interactive)' },
  ];

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>System Monitor</h2>
          <p style={{ color:'var(--text-secondary)',fontSize:14 }}>Live backend and database measurements</p>
        </div>
        <button onClick={() => void refresh()} disabled={loading} className="btn-primary" style={{ height:40 }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''}/>{loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </motion.div>

      {error && <motion.div variants={fadeInUp} style={{ marginBottom:24 }}><EmptyState icon={AlertTriangle} title="Health check failed" description={error}/></motion.div>}

      <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24 }}>
        {loading ? [1,2,3,4].map(key => <LoadingSkeleton key={key} variant="card" height={108}/>) : cards.map(card => (
          <div key={card.label} className="card" style={{ borderLeft:`3px solid ${card.color}` }}>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12 }}>
              <p style={{ fontSize:12,color:'var(--text-muted)',fontWeight:500 }}>{card.label}</p>
              <card.icon size={16} color={card.color}/>
            </div>
            <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:19,fontWeight:600,color:card.color }}>{card.value}</p>
          </div>
        ))}
      </motion.div>

      <motion.div variants={fadeInUp} className="card">
        <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:18 }}>
          <Activity size={17} color="var(--cyan)"/>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'var(--text-primary)' }}>Runtime information</h3>
        </div>
        {!health && !loading ? <p style={{ fontSize:13,color:'var(--text-muted)' }}>No health information is available.</p> : (
          <div style={{ display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:16 }}>
            {[
              ['Service status', health?.status ?? '—'], ['Environment', health?.environment ?? '—'],
              ['API version', health?.version ?? '—'], ['Node runtime', health?.node_version ?? '—'],
              ['Redis', health?.redis === 'not_configured' ? 'Not configured' : health?.redis ?? '—'],
              ['Celery worker', health?.celery === 'not_configured' ? 'Not configured' : health?.celery ?? '—'],
            ].map(([label, value]) => <div key={label}>
              <p style={{ fontSize:11,color:'var(--text-muted)',marginBottom:4 }}>{label.toUpperCase()}</p>
              <p style={{ fontSize:14,color:'var(--text-primary)' }}>{value}</p>
            </div>)}
          </div>
        )}
        <p style={{ fontSize:11,color:'var(--text-muted)',marginTop:20 }}>Last refresh: {lastRefresh ? lastRefresh.toLocaleTimeString() : 'Not yet refreshed'}. Historical CPU and memory charts are hidden because this deployment does not collect time-series telemetry.</p>
      </motion.div>
    </motion.div>
  );
}
