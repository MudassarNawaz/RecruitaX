// src/api/interviews.api.ts
import api from './axiosInstance';
import type { Interview, Question } from '../types';

export const interviewsApi = {
  get: (id: string) => api.get<Interview>(`/api/interviews/${id}`),
  start: (id: string) => api.post<{ sessionId: string }>(`/api/interviews/${id}/start`),
  complete: (id: string) => api.post(`/api/interviews/${id}/complete`),
  getStatus: (id: string) => api.get<{ status: string; steps: Array<{ name: string; done: boolean }> }>(`/api/interviews/${id}/status`),
  getQuestions: (id: string) => api.get<Question[]>(`/api/interviews/${id}/questions`),
  list: (params?: { status?: string }) => api.get<Interview[]>('/api/interviews', { params }),
  reschedule: (id: string, scheduledAt: string) => api.patch(`/api/interviews/${id}/reschedule`, { scheduledAt }),
  practiceComplete: () => api.post('/api/interviews/practice/complete'),
};

// src/api/responses.api.ts - will be inlined since it's small
export const responsesApi = {
  submit: (sessionId: string, questionId: string, videoBlob: Blob) => {
    const form = new FormData();
    form.append('session_id', sessionId);
    form.append('question_id', questionId);
    form.append('video', videoBlob, 'response.webm');
    return api.post('/api/responses', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};
