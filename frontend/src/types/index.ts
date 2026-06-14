// src/types/index.ts — All shared TypeScript types for RecruitaX

export type UserRole = 'candidate' | 'hr_manager' | 'admin';

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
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
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
}

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  status: 'pending' | 'under_review' | 'shortlisted' | 'rejected' | 'interview_scheduled';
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
  scheduledAt: string;
  completedAt?: string;
  timeLimitPerQuestion: number;
  totalQuestions: number;
  sessionId?: string;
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
