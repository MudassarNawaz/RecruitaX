// src/types/index.ts — All shared TypeScript types for RecruitaX

export type UserRole = 'candidate' | 'hr_manager' | 'admin';

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  phone?: string | null;
  avatar?: string;
  company?: string;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  companyLogo?: string;
  location: string;
  type: 'Full-time' | 'Part-time' | 'Contract' | 'Remote';
  salaryMin: number;
  salaryMax: number;
  currency: string;
  skills: string[];
  description: string;
  requirements: string[];
  aiEnabled: boolean;
  status: 'active' | 'closed' | 'draft';
  deadline: string;
  createdAt: string;
  applicantsCount: number;
  questionsCount: number;
  /** Visible to the job owner/admin only; reference answers are never public. */
  interviewQuestions?: Array<{
    questionText: string;
    modelAnswer: string;
    category: string;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    timeLimitSecs: number;
  }>;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
  /** null when the viewer is not a signed-in candidate (anonymous, HR, admin). */
  hasApplied: boolean | null;
  /** The viewer's own interview for this job, if one has been created. */
  myInterviewId: string | null;
}

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  status: 'pending' | 'under_review' | 'shortlisted' | 'selected' | 'rejected' | 'interview_scheduled';
  appliedAt: string;
  updatedAt: string;
  score?: number;
}

export interface Interview {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  candidateId: string;
  candidateName: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  scheduledAt: string | null;
  completedAt?: string | null;
  /** Real values from interview_questions / questions — not assumed defaults. */
  timeLimitPerQuestion: number;
  totalQuestions: number;
  answeredQuestions: number;
  sessionId?: string | null;
  /** null until the AI has finished analysing this interview. */
  score: number | null;
  confidenceLabel: ConfidenceLabel | null;
  analysisStatus: string | null;
}

export interface Question {
  id: string;
  text: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitSecs: number;
  idealAnswer?: string;
}

export interface ResponseEntry {
  questionId: string;
  videoBlob?: Blob;
  duration: number;
  uploadedAt?: string;
}

export interface ScoreBreakdown {
  finalScore: number;
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
  confidence: number;
  emotion: string;
  wpm: number;
  clarity: number;
  transcript?: string;
  aiSummary?: string;
}

// ── AI analysis ──────────────────────────────────────────────────────────────
// The facial-emotion model reports exactly two classes. DeepFace's seven raw
// emotions are collapsed into these before anything is scored or displayed:
// Happy + Neutral -> Confident, everything else -> Not Confident.
export type ConfidenceLabel = 'Confident' | 'Not Confident';

export type AnalysisState = 'pending' | 'queued' | 'running' | 'completed' | 'failed';

/** One recorded answer plus everything the AI derived from it. */
export interface QuestionAnalysis {
  diagnostics?: RecordingDiagnostics | null;
  referenceWarning?: string | null;
  responseId: string | null;
  questionId: string;
  position: number;
  question: string;
  modelAnswer?: string;
  category?: string;
  difficulty?: string;
  transcript: string;
  videoUrl: string | null;
  durationSecs: number | null;
  score: number;
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  confidenceLabel: ConfidenceLabel | null;
  wpm: number | null;
  analysisStatus: AnalysisState;
  analysisError: string | null;
  submittedAt?: string;
}

export interface RecordingDiagnostics {
  used_for_scoring: false;
  audio: { available: boolean; reason?: string; word_count?: number; words_per_minute?: number | null;
    pause_count?: number | null; pause_seconds?: number | null; rms_dbfs?: number | null; clipped_samples_pct?: number; language?: string;
    pitch?: { available: boolean; reason?: string | null; median_hz?: number | null; p10_hz?: number | null; p90_hz?: number | null; sampled_frames?: number; periodic_frames?: number };
    fluency?: { available: boolean; score?: number | null; reason?: string; pause_score?: number; filler_score?: number;
      pause_ratio?: number; filler_count?: number; fillers_per_100_words?: number; filler_detail?: Array<{ term: string; count: number }> } };
  video: { available: boolean; reason?: string; sampled_frames?: number; mean_brightness_pct?: number | null };
}

/** Per-modality audit trail written alongside every score. */
export interface ModalityExplanation {
  modality: 'nlp' | 'emotion' | 'voice';
  label: string;
  available: boolean;
  score: number | null;
  weightRequested: number;
  weightApplied: number;
  contribution: number;
  answersMeasured: number;
}

export interface ScoreExplainability {
  scoringVersion?: string;
  validationStatus?: string;
  requiresHumanReview?: boolean;
  note?: string;
  formula: string;
  weightSource: string;
  weights: { nlp: number; emotion: number; voice: number };
  confidenceModel?: {
    classes: string[];
    threshold: number;
    mapping: Record<string, string[]>;
    note: string;
  };
  modalities: ModalityExplanation[];
  answers: Array<{
    position: number;
    questionId: string;
    question: string;
    score: number | null;
    nlp: number | null;
    emotion: number | null;
    voice: number | null;
    confidenceLabel: ConfidenceLabel | null;
    wpm: number | null;
    modalitiesUnavailable: string[];
    warnings: string[];
  }>;
  coverage: {
    expected: number;
    analysed: number;
    failed: number;
    failures: Array<{ questionId: string; error: string }>;
  };
}

/** Payload behind the candidate feedback screen and the HR review screen. */
export interface InterviewFeedback {
  applicationStatus: string;
  reviewedAt: string | null;
  decisionReason: string | null;
  interviewId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  candidateId: string;
  candidateName: string;
  completedAt: string | null;
  analysisStatus: AnalysisState;
  analysisError: string | null;
  scored: boolean;
  finalScore: number;
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
  confidence: number;
  confidenceLabel: ConfidenceLabel | null;
  confidentPct: number;
  notConfidentPct: number;
  wpm: number;
  clarity: number;
  fluency: number | null;
  grammar: number;
  completeness: number;
  similarity: number;
  rank: number | null;
  isShortlisted: boolean;
  aiSummary: string;
  explainability: ScoreExplainability | null;
  questionBreakdown: QuestionAnalysis[];
}

/** Progress feed for the post-interview processing screen. */
export interface AnalysisStatus {
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  analysisStatus: AnalysisState;
  stage: string | null;
  progress: number;
  error: string | null;
  finalScore: number | null;
  steps: Array<{ name: string; done: boolean }>;
}

/** HR-facing per-answer review row (same shape as the candidate breakdown). */
export type ResponseReview = QuestionAnalysis;

export interface Notification {
  id: string;
  type: 'shortlisted' | 'interview_result' | 'interview_scheduled' | 'general';
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Company {
  id: string;
  name: string;
  email: string;
  industry: string;
  size: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  jobsCount: number;
}

export interface SystemHealth {
  uptime: string;
  cpu: number;
  memory: number;
  redis: 'online' | 'offline';
  db: 'online' | 'offline';
  aiPipeline: 'online' | 'offline';
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}
