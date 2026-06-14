// src/api/admin.api.ts
import api from './axiosInstance';

export interface AdminDashboardStats {
  total_users: number;
  active_candidates: number;
  active_hr_managers: number;
  total_interviews: number;
  completed_interviews: number;
  total_jobs: number;
  system_health: 'healthy' | 'degraded' | 'down';
}

export interface UserListItem {
  user_id: string;
  name: string;
  email: string;
  role: 'candidate' | 'hr_manager' | 'admin';
  is_active: boolean;
  created_at: string;
}

export interface PaginatedUsers {
  items: UserListItem[];
  total: number;
  page: number;
  size: number;
}

export interface UpdateUserPayload {
  name?: string;
  is_active?: boolean;
  role?: 'candidate' | 'hr_manager' | 'admin';
}

export interface QuestionListItem {
  question_id: string;
  question_text: string;
  model_answer: string;
  category: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  time_limit_secs: number;
  is_active: boolean;
  created_at: string;
}

export interface PaginatedQuestions {
  items: QuestionListItem[];
  total: number;
  page: number;
  size: number;
}

export interface CreateQuestionPayload {
  question_text: string;
  model_answer: string;
  classification?: string;
  category: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  time_limit_secs: number;
}

export interface AIConfigPayload {
  nlp_weight: number;
  emotion_weight: number;
  voice_weight: number;
  shortlist_pct?: number;
}

export interface AIConfigResponse {
  config_id: string;
  nlp_weight: number;
  emotion_weight: number;
  voice_weight: number;
  shortlist_pct: number;
  updated_at: string;
}

export interface SystemHealth {
  status: string;
  database: string;
  redis: string;
  celery: string;
  uptime_seconds: number;
}

export const adminApi = {
  // ── Dashboard ──────────────────────────────────────────────────────────────

  /** UC-20: Admin dashboard overview stats */
  getDashboard: () =>
    api.get<AdminDashboardStats>('/api/admin/dashboard'),

  // ── User Management (UC-20) ────────────────────────────────────────────────

  /** UC-20: List all users with filters */
  getUsers: (params?: { page?: number; size?: number; role?: string; search?: string; is_active?: boolean }) =>
    api.get<PaginatedUsers>('/api/admin/users', { params }),

  /** UC-20: Update user (activate/deactivate, change role) */
  updateUser: (userId: string, payload: UpdateUserPayload) =>
    api.put(`/api/admin/users/${userId}`, payload),

  /** UC-20: Delete / deactivate user */
  deleteUser: (userId: string) =>
    api.delete(`/api/admin/users/${userId}`),

  // ── Company Management ─────────────────────────────────────────────────────

  getCompanies: (params?: { page?: number; size?: number; search?: string; status?: string }) =>
    api.get('/api/admin/companies', { params }),

  approveCompany: (companyId: string) =>
    api.put(`/api/admin/companies/${companyId}/approve`),

  rejectCompany: (companyId: string, reason: string) =>
    api.put(`/api/admin/companies/${companyId}/reject`, { reason }),

  // ── Question Bank (UC-21) ──────────────────────────────────────────────────

  /** UC-21: List all questions with filters */
  getQuestions: (params?: { page?: number; size?: number; category?: string; difficulty?: string; search?: string }) =>
    api.get<PaginatedQuestions>('/api/questions', { params }),

  /** UC-21: Get single question detail */
  getQuestion: (questionId: string) =>
    api.get<QuestionListItem>(`/api/questions/${questionId}`),

  /** UC-21: Create a new question */
  createQuestion: (payload: CreateQuestionPayload) =>
    api.post<QuestionListItem>('/api/questions', payload),

  /** UC-21: Update a question */
  updateQuestion: (questionId: string, payload: Partial<CreateQuestionPayload>) =>
    api.put<QuestionListItem>(`/api/questions/${questionId}`, payload),

  /** UC-21: Soft-delete a question */
  deleteQuestion: (questionId: string) =>
    api.delete(`/api/questions/${questionId}`),

  /** UC-21: Bulk import questions from CSV/JSON list */
  bulkImportQuestions: (questions: CreateQuestionPayload[]) =>
    api.post('/api/questions/bulk-import', questions),

  // ── AI Configuration (UC-22) ───────────────────────────────────────────────

  /** UC-22: Get global AI weights config */
  getAIConfig: () =>
    api.get<AIConfigResponse>('/api/ai-config/global'),

  /** UC-22: Update global AI weights (must sum to 1.0) */
  updateAIConfig: (payload: AIConfigPayload) =>
    api.put<AIConfigResponse>('/api/ai-config/global', payload),

  /** UC-22: Get job-specific AI config (falls back to global) */
  getJobAIConfig: (jobId: string) =>
    api.get<AIConfigResponse>(`/api/ai-config/jobs/${jobId}`),

  // ── System Monitor (UC-23) ─────────────────────────────────────────────────

  /** UC-23: Get system health status (DB, Redis, Celery) */
  getSystemHealth: () =>
    api.get<SystemHealth>('/health'),

  /** UC-23: Get system logs (60% phase endpoint) */
  getSystemLogs: (params?: { page?: number; level?: string }) =>
    api.get('/api/admin/system/logs', { params }),
};
