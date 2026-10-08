// src/api/hr.api.ts
import api from './axiosInstance';
import type {
  AnalysisState,
  ConfidenceLabel,
  ScoreExplainability,
} from '../types';

export interface HRDashboardActivity {
  kind: 'application' | 'interview' | 'score';
  at: string | null;
  who: string;
  what: string;
  score: number | null;
}

export interface HRDashboardData {
  stats: {
    totalJobs: number;
    totalApplicants: number;
    interviewsToday: number;
    /** null until at least one interview has been scored — never a placeholder. */
    avgScore: number | null;
    scoredCount: number;
  };
  active_jobs: number;
  total_applications: number;
  pending_interviews: number;
  shortlisted_candidates: number;
  interviews_today: number;
  recentJobs: Array<{
    id: string;
    title: string;
    status: string;
    ai_enabled: boolean;
    deadline: string | null;
    applicants: string;
  }>;
  topCandidates: Array<{
    id: string;
    name: string;
    score: number | null;
    job_title: string;
    confidence_label: ConfidenceLabel | null;
    rank: number | null;
  }>;
  recentActivity: HRDashboardActivity[];
}

export interface ShortlistedItem {
  candidate_id: string;
  name: string;
  email: string;
  job_id: string;
  job_title: string;
  application_status: string;
  interview_status: string | null;
  interview_id: string | null;
  final_score: number | null;
  nlp_score: number | null;
  emotion_score: number | null;
  voice_score: number | null;
  confidence_label: ConfidenceLabel | null;
  rank: number | null;
  is_shortlisted: boolean;
  applied_at: string | null;
}

export interface PaginatedShortlist {
  items: ShortlistedItem[];
  total: number;
  page: number;
  size: number;
}

export interface CandidateScoreDetail {
  aggregate_score: number | null;
  nlp_score: number | null;
  emotion_score: number | null;
  voice_score: number | null;
  final_score: number | null;
  rank: number | null;
  is_shortlisted: boolean;
  confidence_score: number | null;
  confidence_label: ConfidenceLabel | null;
  confident_pct: number | null;
  not_confident_pct: number | null;
  wpm: number | null;
  clarity_score: number | null;
  fluency_score: number | null;
  grammar_score: number | null;
  completeness_score: number | null;
  similarity_score: number | null;
  ai_summary: string | null;
  explainability: ScoreExplainability | null;
}

export interface CandidateReviewDetail {
  ai_enabled: boolean;
  reviewed_at: string | null;
  decision_reason: string | null;
  candidate_id: string;
  name: string;
  email: string;
  phone: string | null;
  joined_at: string | null;
  resume_url: string | null;
  profile_photo_url: string | null;
  skills_profile: string[];
  years_of_experience: number;
  job_id: string;
  job_title: string;
  company: string;
  application_id: string;
  application_status: string;
  applied_at: string | null;
  interview_id: string | null;
  interview_status: string | null;
  completed_at: string | null;
  analysis_status: AnalysisState;
  analysis_error: string | null;
  weights: { nlp: number; emotion: number; voice: number };
  score: CandidateScoreDetail | null;
}

export interface AnalyticsData {
  applications_over_time: Array<{ date: string; count: number }>;
  score_distribution: Array<{ range: string; count: number }>;
  /** Exactly two classes — the model produces no others. */
  emotion_breakdown: Array<{ emotion: ConfidenceLabel; percentage: number; count: number }>;
  confidence_meta: { classified: number; unclassified: number };
  top_jobs: Array<{ job_title: string; application_count: number }>;
  avg_scores: {
    nlp: number;
    emotion: number;
    voice: number;
    final: number;
    wpm: number | null;
    clarity: number | null;
    scored: number;
  };
  funnel: {
    applied: number;
    interviewed: number;
    scored: number;
    shortlisted: number;
    rejected: number;
    selected: number;
  };
}

export interface ShortlistConfig {
  pct: number;
  scored: number;
  shortlisted: number;
}

export interface AutoShortlistResult {
  message: string;
  pct: number;
  total: number;
  shortlisted: number;
}

export const hrApi = {
  /** HR dashboard stats, recent jobs, top candidates and a real activity feed. */
  getDashboard: () => api.get<HRDashboardData>('/api/hr/dashboard'),

  /** UC-16: paginated leaderboard for one job. */
  getJobLeaderboard: (jobId: string, params?: { page?: number; size?: number }) =>
    api.get(`/api/scores/jobs/${jobId}/leaderboard`, { params }),

  /** UC-18: shortlisted candidates, across all jobs or one. */
  getShortlisted: (params?: { job_id?: string; scope?: 'all' | 'shortlisted'; page?: number; size?: number }) =>
    api.get<PaginatedShortlist>('/api/hr/shortlisted', { params }),

  /** Applications awaiting CV review and interview decisions. */
  getApplications: (params?: { job_id?: string; status?: string; page?: number; size?: number }) =>
    api.get<PaginatedShortlist>('/api/hr/applications', { params }),

  /** Candidate review detail. `job_id` disambiguates a candidate who applied to several. */
  getCandidateDetail: (candidateId: string, params?: { job_id?: string }) =>
    api.get<CandidateReviewDetail>(`/api/hr/candidates/${candidateId}`, { params }),

  /** UC-18: shortlist or un-shortlist, scoped to one job. */
  setShortlist: (candidateId: string, payload: { is_shortlisted: boolean; job_id?: string }) =>
    api.patch<{ message: string; job_id: string }>(
      `/api/hr/candidates/${candidateId}/shortlist`, payload,
    ),

  /** Reject an application — persisted, unlike the old local-only button. */
  reject: (candidateId: string, payload: { job_id?: string; reason?: string }) =>
    api.patch<{ message: string; job_id: string }>(
      `/api/hr/candidates/${candidateId}/reject`, payload,
    ),

  decide: (candidateId: string, payload: { job_id: string; status: 'selected' | 'rejected'; reason?: string }) =>
    api.patch<{ message: string; job_id: string; status: string }>(`/api/hr/candidates/${candidateId}/decision`, payload),

  inviteInterview: (candidateId: string, payload: { job_id: string }) =>
    api.post<{ message: string; interview_id: string; already_invited: boolean }>(
      `/api/hr/candidates/${candidateId}/invite-interview`, payload,
    ),

  /** UC-17: video responses with transcripts for interview review. */
  getInterviewResponses: (interviewId: string) =>
    api.get(`/api/interviews/${interviewId}/responses`),

  /** Proposal §1.3.5 — flag the top N% for a job. */
  autoShortlist: (jobId: string, payload?: { pct?: number }) =>
    api.post<AutoShortlistResult>(`/api/hr/jobs/${jobId}/auto-shortlist`, payload ?? {}),

  getShortlistConfig: (jobId: string) =>
    api.get<ShortlistConfig>(`/api/hr/jobs/${jobId}/shortlist-config`),

  setShortlistConfig: (jobId: string, pct: number) =>
    api.put<{ message: string; pct: number }>(`/api/hr/jobs/${jobId}/shortlist-config`, { pct }),

  /** UC-19: analytics for the HR charts. */
  getAnalytics: (params?: { job_id?: string; date_from?: string; date_to?: string }) =>
    api.get<AnalyticsData>('/api/hr/analytics', { params }),
};
