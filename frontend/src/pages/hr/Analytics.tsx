// src/pages/hr/Analytics.tsx
import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart2, TrendingUp, Users, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, RadarChart, PolarGrid, PolarAngleAxis, Radar, PieChart, Pie, Cell,
} from 'recharts';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { AIBadge } from '../../components/shared/AIBadge';
import { hrApi } from '../../api/hr.api';
import type { AnalyticsData } from '../../api/hr.api';
import { jobsApi } from '../../api/jobs.api';
import type { HRJobRow } from '../../api/jobs.api';
import toast from 'react-hot-toast';

const tooltipStyle = {
  background: 'var(--elevated)',
  border: '1px solid rgba(var(--neutral-rgb),0.08)',
  borderRadius: 8,
  color: 'var(--text-primary)',
  fontSize: 12,
};

const CONFIDENCE_COLORS: Record<string, string> = {
  Confident: 'var(--success)',
  'Not Confident': 'var(--warning)',
};

const selectStyle = {
  height: 38,
  padding: '0 12px',
  background: 'var(--surface)',
  border: '1px solid rgba(var(--neutral-rgb),0.08)',
  borderRadius: 10,
  color: 'var(--text-primary)',
  fontSize: 13,
  minWidth: 180,
};

const shortDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [jobs, setJobs] = useState<HRJobRow[]>([]);
  const [jobId, setJobId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    jobsApi.hrList({ pageSize: 100 })
      .then(({ data: page }) => setJobs(page.data))
      .catch(() => setJobs([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: payload } = await hrApi.getAnalytics({ job_id: jobId || undefined });
      setData(payload);
      setError(null);
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setError(detail || 'Could not load analytics.');
      setData(null);
      toast.error(detail || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => { void load(); }, [load]);

  const funnel = data?.funnel;
  const avg = data?.avg_scores;
  const shortlistRate = funnel && funnel.scored > 0
    ? Math.round((funnel.shortlisted / funnel.scored) * 100)
    : null;

  const kpis = [
    { label: 'Interviews Completed', value: funnel ? String(funnel.interviewed) : '—', icon: Users, accent: 'var(--interactive)' },
    { label: 'Shortlist Rate', value: shortlistRate === null ? '—' : `${shortlistRate}%`, icon: TrendingUp, accent: 'var(--success)' },
    { label: 'Avg AI Score', value: avg && avg.scored > 0 ? String(avg.final) : '—', icon: BarChart2, accent: 'var(--cyan)' },
    { label: 'Candidates Scored', value: avg ? String(avg.scored) : '—', icon: CheckCircle2, accent: 'var(--violet)' },
  ];

  // The radar only plots modalities the AI actually measured, so an unmeasured one
  // reads as absent rather than as a zero score.
  const radarData = avg ? [
    { subject: 'Content', A: avg.nlp },
    { subject: 'Confidence', A: avg.emotion },
    { subject: 'Voice', A: avg.voice },
    ...(avg.clarity !== null ? [{ subject: 'Clarity', A: avg.clarity }] : []),
    { subject: 'Overall', A: avg.final },
  ] : [];

  const confidenceSlices = (data?.emotion_breakdown ?? [])
    .filter(slice => slice.count > 0)
    .map(slice => ({
      name: slice.emotion,
      value: slice.percentage,
      count: slice.count,
      color: CONFIDENCE_COLORS[slice.emotion] ?? 'var(--text-secondary)',
    }));

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>HR Analytics</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>AI-powered insights on your recruitment pipeline</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <select value={jobId} onChange={e => setJobId(e.target.value)} style={selectStyle}>
            <option value="">All jobs</option>
            {jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}
          </select>
          <AIBadge label="AI Insights" />
        </div>
      </motion.div>

      {error && !loading && (
        <EmptyState icon={AlertTriangle} title="Analytics unavailable" description={error} />
      )}

      {!error && (
        <>
          {/* KPIs */}
          <motion.div variants={fadeInUp} style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 24 }}>
            {kpis.map(kpi => (
              <div key={kpi.label} className="card" style={{ borderLeft: `3px solid ${kpi.accent}40`, padding: '20px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                  <p className="kpi-label">{kpi.label}</p>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: `${kpi.accent}15`, border: `1px solid ${kpi.accent}25`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <kpi.icon size={17} color={kpi.accent} />
                  </div>
                </div>
                {loading
                  ? <LoadingSkeleton variant="text" height={32} />
                  : <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 32, fontWeight: 600, color: kpi.value === '—' ? 'var(--text-muted)' : kpi.accent, lineHeight: 1 }}>{kpi.value}</p>}
              </div>
            ))}
          </motion.div>

          {/* Hiring funnel — every number is a COUNT(*) from the database */}
          <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 20 }}>
            <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 18 }}>Hiring Funnel</h3>
            {loading ? <LoadingSkeleton variant="card" height={72} /> : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12 }}>
                {[
                  { label: 'Applied', value: funnel?.applied ?? 0, color: 'var(--interactive)' },
                  { label: 'Interviewed', value: funnel?.interviewed ?? 0, color: 'var(--cyan)' },
                  { label: 'Scored', value: funnel?.scored ?? 0, color: 'var(--violet)' },
                  { label: 'Shortlisted', value: funnel?.shortlisted ?? 0, color: 'var(--success)' },
                  { label: 'Rejected', value: funnel?.rejected ?? 0, color: 'var(--danger)' },
                  { label: 'Selected by HR', value: funnel?.selected ?? 0, color: 'var(--success)' },
                ].map(step => (
                  <div key={step.label} style={{ background: 'var(--deep)', border: '1px solid rgba(var(--neutral-rgb),0.05)', borderRadius: 12, padding: '14px 16px' }}>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, letterSpacing: 0.3 }}>{step.label.toUpperCase()}</p>
                    <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 24, fontWeight: 600, color: step.color, lineHeight: 1 }}>{step.value}</p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Charts row 1 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>Applications Over Time</h3>
              {loading ? <LoadingSkeleton variant="card" height={200} />
                : (data?.applications_over_time.length ?? 0) === 0
                  ? <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '60px 0', textAlign: 'center' }}>No applications in this period.</p>
                  : (
                    <ResponsiveContainer width="100%" height={200}>
                      <AreaChart data={data?.applications_over_time.map(d => ({ ...d, label: shortDate(d.date) }))}>
                        <defs>
                          <linearGradient id="appGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--interactive)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--interactive)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="rgba(var(--neutral-rgb),0.04)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Area type="monotone" dataKey="count" stroke="var(--interactive)" strokeWidth={2} fill="url(#appGrad)" name="Applications" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
            </motion.div>

            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>Score Distribution</h3>
              {loading ? <LoadingSkeleton variant="card" height={200} />
                : (data?.score_distribution.length ?? 0) === 0
                  ? <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '60px 0', textAlign: 'center' }}>No interviews have been scored yet.</p>
                  : (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={data?.score_distribution} barCategoryGap="35%">
                        <CartesianGrid stroke="rgba(var(--neutral-rgb),0.04)" vertical={false} />
                        <XAxis dataKey="range" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="count" fill="var(--cyan)" opacity={0.8} radius={[4, 4, 0, 0]} name="Candidates" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
            </motion.div>
          </div>

          {/* Charts row 2 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
            <motion.div variants={fadeInUp} className="card">
              <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>Avg Modality Scores</h3>
              {loading ? <LoadingSkeleton variant="card" height={220} />
                : !avg || avg.scored === 0
                  ? <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '80px 0', textAlign: 'center' }}>Nothing scored yet.</p>
                  : (
                    <ResponsiveContainer width="100%" height={220}>
                      <RadarChart data={radarData}>
                        <PolarGrid stroke="rgba(var(--neutral-rgb),0.06)" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                        <Radar name="Avg Score" dataKey="A" stroke="var(--violet)" fill="var(--violet)" fillOpacity={0.15} strokeWidth={2} />
                        <Tooltip contentStyle={tooltipStyle} />
                      </RadarChart>
                    </ResponsiveContainer>
                  )}
            </motion.div>

            {/* Two classes only — Confident / Not Confident. */}
            <motion.div variants={fadeInUp} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Confidence Distribution</h3>
                <AIBadge label="Emotion AI" />
              </div>
              {loading ? <LoadingSkeleton variant="card" height={220} />
                : confidenceSlices.length === 0
                  ? <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '80px 0', textAlign: 'center' }}>No confidence readings yet — the AI needs a completed interview with a visible face.</p>
                  : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                        <ResponsiveContainer width="50%" height={180}>
                          <PieChart>
                            <Pie data={confidenceSlices} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                              {confidenceSlices.map(slice => <Cell key={slice.name} fill={slice.color} />)}
                            </Pie>
                            <Tooltip contentStyle={tooltipStyle} formatter={(value: any) => `${value}%`} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                          {confidenceSlices.map(slice => (
                            <div key={slice.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 10, height: 10, borderRadius: '50%', background: slice.color, flexShrink: 0 }} />
                              <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>{slice.name}</span>
                              <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: slice.color }}>
                                {slice.value}%
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 28, textAlign: 'right' }}>({slice.count})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      {(data?.confidence_meta.unclassified ?? 0) > 0 && (
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 14, lineHeight: 1.6 }}>
                          {data?.confidence_meta.unclassified} candidate(s) have no confidence reading — the face was not
                          detected in their recording, so they are excluded rather than counted as Not Confident.
                        </p>
                      )}
                    </>
                  )}
            </motion.div>
          </div>

          {/* Top jobs by application volume */}
          <motion.div variants={fadeInUp} className="card">
            <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 18 }}>Most Applied Roles</h3>
            {loading ? <LoadingSkeleton variant="card" height={120} />
              : (data?.top_jobs.length ?? 0) === 0
                ? <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No applications yet.</p>
                : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {data?.top_jobs.map(job => {
                      const max = Math.max(...(data.top_jobs.map(j => j.application_count)), 1);
                      return (
                        <div key={job.job_title} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <span style={{ fontSize: 13, color: 'var(--text-secondary)', width: 200, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.job_title}</span>
                          <div style={{ flex: 1, height: 8, background: 'rgba(var(--neutral-rgb),0.04)', borderRadius: 4, overflow: 'hidden' }}>
                            <div style={{ width: `${(job.application_count / max) * 100}%`, height: '100%', background: 'linear-gradient(90deg,var(--primary),var(--cyan))', borderRadius: 4 }} />
                          </div>
                          <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', width: 36, textAlign: 'right' }}>{job.application_count}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
          </motion.div>
        </>
      )}
    </motion.div>
  );
}
