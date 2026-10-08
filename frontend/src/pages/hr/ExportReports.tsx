// src/pages/hr/ExportReports.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, FileText, BarChart2, Users, Calendar, Table } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { reportsApi, saveBlob, reportErrorMessage } from '../../api/reports.api';
import { jobsApi } from '../../api/jobs.api';
import type { HRJobRow } from '../../api/jobs.api';
import toast from 'react-hot-toast';

const REPORT_TYPES = [
  { id: 'candidates', icon: Users, title: 'Candidate Report', desc: 'All applicants, available scores and current HR decisions', format: 'CSV + PDF' },
  { id: 'interviews', icon: BarChart2, title: 'Interview Analytics', desc: 'Interview status, answer-content score distributions and results by job', format: 'CSV + PDF' },
  { id: 'shortlisted', icon: FileText, title: 'Shortlist Report', desc: 'Candidates explicitly shortlisted by HR for further review', format: 'CSV + PDF' },
  { id: 'full', icon: Download, title: 'Complete HR Report', desc: 'All-in-one report with candidate data, content scores and HR decisions', format: 'CSV + PDF' },
];

type Pending = { id: string; format: 'pdf' | 'csv' } | null;

export default function ExportReports() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [pending, setPending] = useState<Pending>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [jobId, setJobId] = useState('');
  const [jobs, setJobs] = useState<HRJobRow[]>([]);

  // A recruiter usually wants one role's candidates, so offer their jobs as a filter.
  useEffect(() => {
    jobsApi.hrList({ pageSize: 100 })
      .then(({ data }) => setJobs(data.data))
      .catch(() => { setJobs([]); toast.error('Could not load job filters. Please refresh.'); });
  }, []);

  const handleExport = async (id: string, format: 'pdf' | 'csv') => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      toast.error('The start date is after the end date.');
      return;
    }
    setPending({ id, format });
    const payload = {
      type: id,
      job_id: jobId || undefined,
      from: dateFrom || undefined,
      to: dateTo || undefined,
      timeZone,
    };
    try {
      const { data: blob, headers } = format === 'pdf'
        ? await reportsApi.exportPDF(payload)
        : await reportsApi.exportCSV(payload);

      // A report with no rows still returns 200, so tell the recruiter rather than
      // handing them a file that looks broken.
      if (blob.size === 0) {
        toast.error('No data matched this selection.');
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      await saveBlob(blob, `recruitax_${id}_${stamp}.${format}`);
      toast.success(headers['x-report-row-count'] === '0'
        ? `${format.toUpperCase()} download started — no matching records. Try a wider date range or another report type.`
        : `${format.toUpperCase()} download started`);
    } catch (err: unknown) {
      toast.error(await reportErrorMessage(err));
    } finally {
      setPending(null);
    }
  };

  const busy = (id: string, format: 'pdf' | 'csv') => pending?.id === id && pending?.format === format;

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Export Reports</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Generate and download recruitment reports</p>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <Calendar size={18} color="var(--text-muted)" />
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Date Range:</p>
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="input-dark" style={{ width: 160, colorScheme: 'inherit' }} />
        <span style={{ color: 'var(--text-muted)' }}>to</span>
        <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="input-dark" style={{ width: 160, colorScheme: 'inherit' }} />

        <div style={{ width: 1, height: 24, background: 'rgba(var(--neutral-rgb),0.06)' }} />
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Job:</p>
        <select value={jobId} onChange={e => setJobId(e.target.value)} className="input-dark" style={{ width: 220, colorScheme: 'inherit' }}>
          <option value="">All jobs</option>
          {jobs.map(j => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
      </motion.div>

      {/* Report Cards */}
      <p style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 18 }}>
        Dates include both selected days in {timeZone}. Interview Analytics filters by interview date; other reports use the application date.
        PDFs include formatted summaries. CSV files contain the matching records for spreadsheet analysis.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {REPORT_TYPES.map(r => (
          <motion.div key={r.id} variants={fadeInUp} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: 'rgba(27,79,216,0.12)', border: '1px solid rgba(27,79,216,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <r.icon size={20} color="var(--interactive)" />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontFamily: '"Sora",sans-serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>{r.title}</p>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{r.desc}</p>
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Format: <span style={{ color: 'var(--text-secondary)' }}>{r.format}</span></span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => handleExport(r.id, 'csv')} className="btn-ghost" style={{ height: 36, fontSize: 12, padding: '0 14px' }} disabled={pending !== null}>
                  <Table size={13} />{busy(r.id, 'csv') ? '…' : 'CSV'}
                </button>
                <button onClick={() => handleExport(r.id, 'pdf')} className="btn-primary" style={{ height: 36, fontSize: 12, padding: '0 16px' }} disabled={pending !== null}>
                  <Download size={13} />{busy(r.id, 'pdf') ? 'Generating…' : 'PDF'}
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
