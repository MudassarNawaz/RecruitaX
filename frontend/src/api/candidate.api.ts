// src/api/candidate.api.ts
import api from './axiosInstance';
import type { ConfidenceLabel } from '../types';

export interface CandidateProfileUpdate {
  name?: string;
  phone?: string;
  headline?: string;
  skills_profile?: string[];
  years_of_experience?: number;
  linkedin_url?: string;
  portfolio_url?: string;
  bio?: string;
}

export interface CandidateProfile {
  user_id: string;
  name: string;
  email: string;
  phone: string | null;
  skills_profile: string[];
  headline: string | null;
  bio: string | null;
  resume_url: string | null;
  profile_photo_url: string | null;
}

export interface DashboardApplication {
  application_id: string;
  job_title: string;
  company: string;
  status: string;
  applied_at: string;
  /** null until the AI has scored the interview for this application. */
  score: number | null;
}

export interface DashboardInterview {
  interview_id: string;
  job_title: string;
  company: string;
  completed_at: string | null;
  score: number | null;
  confidence_label: ConfidenceLabel | null;
}

export interface DashboardStats {
  pending_interviews: number;
  applications_count: number;
  completed_interviews: number;
  shortlisted_count: number;
  /** MAX(final_score) across this candidate's scored interviews — null if none. */
  best_score: number | null;
  best_score_detail: {
    final_score: number;
    nlp_score: number | null;
    emotion_score: number | null;
    voice_score: number | null;
  } | null;
  next_interview: {
    interview_id: string;
    job_title: string;
    company: string;
    scheduled_at: string | null;
  } | null;
  recent_applications: DashboardApplication[];
  recent_interviews: DashboardInterview[];
}

export interface MyApplication {
  id: string;
  job_id: string;
  job_title: string;
  company: string;
  location: string;
  type: string;
  status: string;
  applied_at: string;
  updated_at: string | null;
  /** null until an interview has been created for this application. */
  interview_id: string | null;
  interview_status: string | null;
  score: number | null;
  confidence_label: ConfidenceLabel | null;
}

export interface PaginatedApplications {
  items: MyApplication[];
  total: number;
  page: number;
  size: number;
}

export const candidateApi = {
  /** Candidate dashboard summary stats */
  getDashboard: () =>
    api.get<DashboardStats>('/api/candidates/dashboard'),

  /** Get candidate's own job applications */
  getApplications: (params?: { page?: number; size?: number }) =>
    api.get<PaginatedApplications>('/api/jobs/my-applications', { params }),

  /** Get candidate's own profile */
  getProfile: () =>
    api.get<CandidateProfile>('/api/candidates/profile'),

  /** Update skills and experience */
  updateProfile: (data: CandidateProfileUpdate) =>
    api.put('/api/candidates/profile', data),

  /** Upload resume (PDF/DOCX) */
  uploadResume: (file: File) => {
    const form = new FormData();
    form.append('resume', file);
    return api.post('/api/candidates/resume', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  deleteResume: () => api.delete('/api/candidates/resume'),

  uploadPhoto: (file: File) => {
    const form = new FormData();
    form.append('photo', file);
    return api.post<{ profile_photo_url: string }>('/api/candidates/photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};
