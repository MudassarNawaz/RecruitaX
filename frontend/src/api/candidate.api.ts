// src/api/candidate.api.ts
import api from './axiosInstance';

export interface CandidateProfileUpdate {
  skills_profile?: string[];
  years_of_experience?: number;
  linkedin_url?: string;
  portfolio_url?: string;
  bio?: string;
}

export interface DashboardStats {
  pending_interviews: number;
  applications_count: number;
  completed_interviews: number;
  shortlisted_count: number;
  next_interview: {
    interview_id: string;
    job_title: string;
    scheduled_at: string;
  } | null;
}

export const candidateApi = {
  /** Candidate dashboard summary stats */
  getDashboard: () =>
    api.get<DashboardStats>('/api/candidates/dashboard'),

  /** Get candidate's own job applications */
  getApplications: (params?: { page?: number; size?: number }) =>
    api.get('/api/jobs/my-applications', { params }),

  /** Get candidate's own profile */
  getProfile: () =>
    api.get('/api/candidates/profile'),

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
};
