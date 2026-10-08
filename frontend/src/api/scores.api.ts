// src/api/scores.api.ts
import api from './axiosInstance';
import type { ConfidenceLabel } from '../types';

export interface ScoreBreakdown {
  nlp_score: number;
  emotion_score: number;
  voice_score: number;
}

export interface CandidateScore {
  candidate_id: string;
  job_id: string;
  interview_id: string;
  aggregate_score: number | null;
  final_score: number | null;
  nlp_score: number | null;
  emotion_score: number | null;
  voice_score: number | null;
  confidence_score: number | null;
  /** Two classes only — the model produces no others. */
  confidence_label: ConfidenceLabel | null;
  wpm: number | null;
  clarity_score: number | null;
  fluency_score: number | null;
  grammar_score: number | null;
  completeness_score: number | null;
  similarity_score: number | null;
  rank: number | null;
  is_shortlisted: boolean;
  interview_status: string;
  generated_at: string;
}

export interface ScorePendingResponse {
  status: 'pending';
  analysis_status: string;
  analysis_error: string | null;
  message: string;
}

export interface LeaderboardEntry {
  rank: number;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  interview_id: string | null;
  /** null when the modality could not be measured — never rendered as a zero. */
  final_score: number | null;
  nlp_score: number | null;
  emotion_score: number | null;
  voice_score: number | null;
  confidence_score: number | null;
  confidence_label: ConfidenceLabel | null;
  wpm: number | null;
  is_shortlisted: boolean;
  application_status: string | null;
  generated_at: string;
}

export interface PaginatedLeaderboard {
  job: { job_id: string; title: string; status: string };
  /** The automatic cutoff percentage from ai_config, so the UI can show it. */
  shortlist_pct: number;
  items: LeaderboardEntry[];
  total: number;
  page: number;
  size: number;
}

export interface AutoShortlistResult {
  candidate_ids: string[];
  recommended: number;
  total: number;
  shortlisted: number;
  pct: number;
  cutoff: number | null;
  message: string;
}

export const scoresApi = {
  /**
   * UC-08: View Feedback — get candidate's score for a specific interview.
   * Returns ScorePendingResponse if AI has not yet run.
   */
  getInterviewScore: (interviewId: string) =>
    api.get<CandidateScore | ScorePendingResponse>(`/api/scores/interviews/${interviewId}`),

  /**
   * UC-16: Get ranked leaderboard for a job posting (HR/Admin only).
   */
  getJobLeaderboard: (jobId: string, params?: { page?: number; size?: number }) =>
    api.get<PaginatedLeaderboard>(`/api/scores/jobs/${jobId}/leaderboard`, { params }),

  /**
   * Shortlist one candidate. `job_id` matters: a candidate can hold scores on
   * several jobs, and without it the API has to guess which one is meant.
   */
  shortlist: (candidateId: string, payload: { is_shortlisted: boolean; job_id?: string }) =>
    api.patch<{ message: string }>(`/api/hr/candidates/${candidateId}/shortlist`, payload),

  /** UC-17: re-run the automatic top-N% shortlist for a job (proposal §1.3.5). */
  autoShortlist: (jobId: string, payload?: { pct?: number }) =>
    api.post<AutoShortlistResult>(`/api/scores/jobs/${jobId}/auto-shortlist`, payload ?? {}),
};
