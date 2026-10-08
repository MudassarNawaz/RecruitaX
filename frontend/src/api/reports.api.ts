// src/api/reports.api.ts
import api from './axiosInstance';
export { saveBlob, readBlobError, reportErrorMessage } from '../utils/reportDownload';

export interface ExportPayload {
  /** One of the Export Reports card ids: candidates | interviews | shortlisted | full. */
  type?: string;
  job_id?: string;
  candidate_ids?: string[];
  /** ISO date (yyyy-mm-dd), inclusive on both ends. */
  from?: string;
  to?: string;
  timeZone?: string;
}

export const reportsApi = {
  /** UC-19: multi-candidate PDF report — returns a blob. */
  exportPDF: (payload: ExportPayload) =>
    api.post<Blob>('/api/reports/export/pdf', payload, { responseType: 'blob', timeout: 120000 }),

  /** UC-19: multi-candidate CSV report — returns a blob. */
  exportCSV: (payload: ExportPayload) =>
    api.post<Blob>('/api/reports/export/csv', payload, { responseType: 'blob', timeout: 120000 }),

  /**
   * One interview's report: answer content, diagnostics and transcripts. Accessible to the
   * candidate who sat it, the HR manager who owns the job, and admins.
   */
  interviewPDF: (interviewId: string) =>
    api.get<Blob>(`/api/reports/interview/${interviewId}/pdf`, {
      responseType: 'blob',
      timeout: 120000,
    }),
};
