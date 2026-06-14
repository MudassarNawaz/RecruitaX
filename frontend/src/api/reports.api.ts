// src/api/reports.api.ts
import api from './axiosInstance';

export interface ExportPayload {
  type?: string;
  job_id?: string;
  candidate_ids?: string[];
  from?: string;
  to?: string;
}

export const reportsApi = {
  /** UC-19: Export PDF report — returns blob */
  exportPDF: (payload: ExportPayload) =>
    api.post('/api/reports/export/pdf', payload, { responseType: 'blob' }),

  /** UC-19: Export CSV report — returns blob */
  exportCSV: (payload: ExportPayload) =>
    api.post('/api/reports/export/csv', payload, { responseType: 'blob' }),
};
