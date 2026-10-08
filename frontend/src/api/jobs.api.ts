// src/api/jobs.api.ts
import api from './axiosInstance';
import type { Job, PaginatedResponse } from '../types';

export interface InterviewTemplateQuestion {
  questionText: string;
  modelAnswer: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  timeLimitSecs: number;
}

export interface JobFilters {
  page?: number; pageSize?: number; search?: string;
  category?: string; type?: string; skills?: string[];
  salaryMin?: number; salaryMax?: number; aiEnabled?: boolean;
  status?: string;
}

export interface CreateJobPayload {
  title: string; description: string; requirements: string[];
  location: string; type: string; salaryMin: number; salaryMax: number;
  skills: string[]; deadline: string; aiEnabled: boolean;
  interviewQuestions: InterviewTemplateQuestion[];
  nlpWeight: number; emotionWeight: number; voiceWeight: number;
}

export interface InterviewTemplateSuggestionRequest {
  title: string;
  description: string;
  skills: string[];
  requirements: string[];
}

export interface InterviewTemplateSuggestionResult {
  questions: InterviewTemplateQuestion[];
  source: 'AI-assisted draft' | 'Automatic role-specific questions';
}

export interface ApplyResult {
  message: string;
  /** True when the candidate had already applied — no new application was made. */
  already_applied: boolean;
  application_id: string;
  /** The interview created for this application, or null for non-AI jobs. */
  interview_id: string | null;
}

/**
 * A job as HR sees it in their own management list.
 *
 * Deliberately not `Job`: that type carries `hasApplied`/`myInterviewId`, which
 * only mean something for a signed-in candidate, and this endpoint scopes to
 * `hr_id` rather than to public/active jobs.
 */
export interface HRJobRow {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  salaryMin: number;
  salaryMax: number;
  currency: string;
  skills: string[];
  description: string;
  requirements: string[];
  aiEnabled: boolean;
  status: 'active' | 'closed' | 'draft';
  deadline: string | null;
  createdAt: string;
  applicants: number;
  applicantsCount: number;
  questionsCount: number;
  /** How many applicants the AI has actually scored. */
  scoredCount: number;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
}

export interface HRJobStats {
  activeJobs: number;
  draftJobs: number;
  closedJobs: number;
  totalJobs: number;
  totalApplicants: number;
}

export const jobsApi = {
  list: (filters: JobFilters = {}) =>
    api.get<PaginatedResponse<Job>>('/api/jobs', { params: filters }),

  detail: (id: string) => api.get<Job>(`/api/jobs/${id}`),

  apply: (id: string) => api.post<ApplyResult>(`/api/jobs/${id}/apply`),

  create: (payload: CreateJobPayload) => api.post<Job>('/api/jobs', payload),

  suggestInterviewTemplate: (payload: InterviewTemplateSuggestionRequest) =>
    api.post<InterviewTemplateSuggestionResult>('/api/jobs/interview-template/suggest', payload),

  update: (id: string, payload: Partial<CreateJobPayload>) =>
    api.put<Job>(`/api/jobs/${id}`, payload),

  delete: (id: string) => api.delete(`/api/jobs/${id}`),

  updateStatus: (id: string, status: 'active' | 'draft' | 'closed') =>
    api.patch(`/api/jobs/${id}/status`, { status }),

  hrList: (filters: JobFilters = {}) =>
    api.get<PaginatedResponse<HRJobRow>>('/api/hr/jobs', { params: filters }),

  hrStats: () =>
    api.get<HRJobStats>('/api/hr/jobs/stats'),

  getLeaderboard: (jobId: string, params?: { page?: number; pageSize?: number }) =>
    api.get(`/api/jobs/${jobId}/leaderboard`, { params }),
};
