// src/api/scores.api.ts
import api from './axiosInstance';

export interface ScoreBreakdown {
  nlp_score: number;
  emotion_score: number;
  voice_score: number;
}

export interface CandidateScore {
  candidate_id: string;
  job_id: string;
  interview_id: string;
  aggregate_score: number;
  final_score: number;
  nlp_score: number;
  emotion_score: number;
  voice_score: number;
  rank: number | null;
  is_shortlisted: boolean;
  generated_at: string;
}

export interface ScorePendingResponse {
  status: 'pending';
  message: string;
}

export interface LeaderboardEntry {
  rank: number;
  candidate_id: string;
  candidate_name: string;
  final_score: number;
  nlp_score: number;
  emotion_score: number;
  voice_score: number;
  is_shortlisted: boolean;
}

export interface PaginatedLeaderboard {
  items: LeaderboardEntry[];
  total: number;
  page: number;
  size: number;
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

  shortlist: (candidateId: string) =>
    api.patch(`/api/hr/candidates/${candidateId}/shortlist`, { is_shortlisted: true }),
};
