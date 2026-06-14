// src/api/jobs.api.ts
import api from './axiosInstance';
import type { Job, PaginatedResponse } from '../types';

export interface JobFilters {
  page?: number; pageSize?: number; search?: string;
  category?: string; type?: string; skills?: string[];
  salaryMin?: number; salaryMax?: number; aiEnabled?: boolean;
}

export interface CreateJobPayload {
  title: string; description: string; requirements: string[];
  location: string; type: string; salaryMin: number; salaryMax: number;
  skills: string[]; deadline: string; aiEnabled: boolean;
  questionIds: string[]; nlpWeight: number; emotionWeight: number; voiceWeight: number;
}

export const jobsApi = {
  list: (filters: JobFilters = {}) =>
    api.get<PaginatedResponse<Job>>('/api/jobs', { params: filters }),

  detail: (id: string) => api.get<Job>(`/api/jobs/${id}`),

  apply: (id: string) => api.post(`/api/jobs/${id}/apply`),

  create: (payload: CreateJobPayload) => api.post<Job>('/api/jobs', payload),

  update: (id: string, payload: Partial<CreateJobPayload>) =>
    api.put<Job>(`/api/jobs/${id}`, payload),

  delete: (id: string) => api.delete(`/api/jobs/${id}`),

  hrList: (filters: JobFilters = {}) =>
    api.get<PaginatedResponse<Job>>('/api/hr/jobs', { params: filters }),

  getLeaderboard: (jobId: string, params?: { page?: number; pageSize?: number }) =>
    api.get(`/api/jobs/${jobId}/leaderboard`, { params }),
};
