// src/api/interviews.api.ts
import api from './axiosInstance';
import type { SessionEvent, SessionEventInput } from '../types/sessionEvents';
import type { Interview, Question, InterviewFeedback, AnalysisStatus, ResponseReview } from '../types';

export const interviewsApi = {
  getEvents: (id: string) => api.get<SessionEvent[]>(`/api/interviews/${id}/events`),
  recordEvents: (id: string, sessionId: string, events: SessionEventInput[]) =>
    api.post(`/api/interviews/${id}/events`, { sessionId, events }, { timeout: 5000 }),
  get: (id: string) => api.get<Interview>(`/api/interviews/${id}`),
  start: (id: string) => api.post<{ sessionId: string }>(`/api/interviews/${id}/start`),
  complete: (id: string) => api.post<{ message: string; status: string }>(`/api/interviews/${id}/complete`),
  getStatus: (id: string) => api.get<AnalysisStatus>(`/api/interviews/${id}/status`),
  getQuestions: (id: string) => api.get<Question[]>(`/api/interviews/${id}/questions`),
  getFeedback: (id: string) => api.get<InterviewFeedback>(`/api/interviews/${id}/feedback`),
  getResponses: (id: string) => api.get<ResponseReview[]>(`/api/interviews/${id}/responses`),
  reanalyze: (id: string) => api.post<{ message: string }>(`/api/interviews/${id}/reanalyze`),
  list: (params?: { status?: string }) => api.get<Interview[]>('/api/interviews', { params }),
  reschedule: (id: string, scheduledAt: string) => api.patch(`/api/interviews/${id}/reschedule`, { scheduledAt }),
  practiceComplete: () => api.post('/api/interviews/practice/complete'),
};

export interface SubmitResponseArgs {
  /** Session token returned by interviewsApi.start — how the backend links the answer. */
  sessionId: string;
  /** Interview id, cross-checked against the active session by the backend. */
  interviewId: string;
  questionId: string;
  videoBlob: Blob;
  /** Measured length of the recording, used for words-per-minute. */
  durationSecs: number;
}

export const responsesApi = {
  submit: ({ sessionId, interviewId, questionId, videoBlob, durationSecs }: SubmitResponseArgs) => {
    const form = new FormData();
    // Order matters: multer reads these text fields while streaming, and the
    // storage engine needs them to build the filename before the file arrives.
    form.append('session_id', sessionId);
    form.append('interview_id', interviewId);
    form.append('question_id', questionId);
    form.append('duration_secs', String(durationSecs));
    form.append('video', videoBlob, 'response.webm');
    return api.post<{ response_id: string; interview_id: string; video_url: string }>(
      '/api/responses',
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
  },
};
