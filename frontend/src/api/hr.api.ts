// src/api/hr.api.ts
import api from './axiosInstance';

export interface HRDashboardStats {
  active_jobs: number;
  total_applications: number;
  pending_interviews: number;
  shortlisted_candidates: number;
  interviews_today: number;
}

export interface CandidateListItem {
  candidate_id: string;
  name: string;
  email: string;
  job_title: string;
  application_status: string;
  interview_status: string | null;
  final_score: number | null;
  is_shortlisted: boolean;
  applied_at: string;
}

export interface PaginatedCandidates {
  items: CandidateListItem[];
  total: number;
  page: number;
  size: number;
}

export interface CandidateReviewDetail {
  candidate_id: string;
  name: string;
  email: string;
  resume_url: string | null;
  skills_profile: string[];
  years_of_experience: number;
  job_title: string;
  application_id: string;
  interview_id: string | null;
  interview_status: string | null;
  score: {
    aggregate_score: number;
    nlp_score: number;
    emotion_score: number;
    voice_score: number;
    final_score: number;
    rank: number | null;
    is_shortlisted: boolean;
  } | null;
}

export interface ShortlistPayload {
  is_shortlisted: boolean;
}

export interface AnalyticsData {
  applications_over_time: Array<{ date: string; count: number }>;
  score_distribution: Array<{ range: string; count: number }>;
  emotion_breakdown: Array<{ emotion: string; percentage: number }>;
  top_jobs: Array<{ job_title: string; application_count: number }>;
  avg_scores: { nlp: number; emotion: number; voice: number };
}

export const hrApi = {
  /** HR Dashboard stats */
  getDashboard: () =>
    api.get<HRDashboardStats>('/api/hr/dashboard'),

  /**
   * UC-16: Get paginated candidates for a job's leaderboard (shortlisting view).
   * Delegates to /api/scores/jobs/{jobId}/leaderboard
   */
  getJobLeaderboard: (jobId: string, params?: { page?: number; size?: number }) =>
    api.get(`/api/scores/jobs/${jobId}/leaderboard`, { params }),

  /** UC-18: Get all shortlisted candidates (across all jobs or per job) */
  getShortlisted: (params?: { job_id?: string; page?: number; size?: number }) =>
    api.get<PaginatedCandidates>('/api/hr/shortlisted', { params }),

  /** Get candidate review detail for HR — includes score, resume, interview status */
  getCandidateDetail: (candidateId: string) =>
    api.get<CandidateReviewDetail>(`/api/hr/candidates/${candidateId}`),

  /** UC-18: Shortlist or un-shortlist a candidate */
  setShortlist: (candidateId: string, payload: ShortlistPayload) =>
    api.patch(`/api/hr/candidates/${candidateId}/shortlist`, payload),

  /** UC-17: Get video response URLs for reviewing a candidate's interview */
  getInterviewResponses: (interviewId: string) =>
    api.get(`/api/interviews/${interviewId}/responses`),

  /** UC-15: Get all jobs created by this HR manager */
  getMyJobs: (params?: { page?: number; size?: number; status?: string }) =>
    api.get('/api/jobs', { params }),

  /** UC-19: Analytics data for HR dashboard charts */
  getAnalytics: (params?: { job_id?: string; date_from?: string; date_to?: string }) =>
    api.get<AnalyticsData>('/api/hr/analytics', { params }),

  /** UC-19: Export report — PDF blob */
  exportPDF: (payload: { job_id?: string; candidate_ids?: string[] }) =>
    api.post('/api/reports/export/pdf', payload, { responseType: 'blob' }),

  /** UC-19: Export report — CSV blob */
  exportCSV: (payload: { job_id?: string; candidate_ids?: string[] }) =>
    api.post('/api/reports/export/csv', payload, { responseType: 'blob' }),
};
