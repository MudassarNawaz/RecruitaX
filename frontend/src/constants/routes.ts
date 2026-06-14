// src/constants/routes.ts
export const ROUTES = {
  // Public
  LANDING: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',

  // Candidate
  CANDIDATE_DASHBOARD: '/candidate/dashboard',
  CANDIDATE_JOBS: '/candidate/jobs',
  CANDIDATE_JOB_DETAIL: (id: string) => `/candidate/jobs/${id}`,
  CANDIDATE_APPLICATIONS: '/candidate/applications',
  CANDIDATE_INTERVIEWS: '/candidate/interviews',
  CANDIDATE_LIVE_INTERVIEW: (id: string) => `/candidate/interview/live/${id}`,
  CANDIDATE_PRACTICE: '/candidate/interview/practice',
  CANDIDATE_INTERVIEW_COMPLETE: (id: string) => `/candidate/interview/${id}/complete`,
  CANDIDATE_FEEDBACK: (id: string) => `/candidate/interview/${id}/feedback`,
  CANDIDATE_PROFILE: '/candidate/profile',

  // HR
  HR_DASHBOARD: '/hr/dashboard',
  HR_JOBS: '/hr/jobs',
  HR_CREATE_JOB: '/hr/jobs/create',
  HR_EDIT_JOB: (id: string) => `/hr/jobs/${id}/edit`,
  HR_LEADERBOARD: (id: string) => `/hr/jobs/${id}/leaderboard`,
  HR_CANDIDATE_REVIEW: (id: string) => `/hr/candidates/${id}`,
  HR_SHORTLISTED: '/hr/shortlisted',
  HR_ANALYTICS: '/hr/analytics',
  HR_REPORTS: '/hr/reports',

  // Admin
  ADMIN_DASHBOARD: '/admin/dashboard',
  ADMIN_USERS: '/admin/users',
  ADMIN_COMPANIES: '/admin/companies',
  ADMIN_QUESTIONS: '/admin/questions',
  ADMIN_AI_SETTINGS: '/admin/ai-settings',
  ADMIN_MONITOR: '/admin/monitor',
} as const;

export const getRoleDashboard = (role: string): string => {
  switch (role) {
    case 'candidate':  return ROUTES.CANDIDATE_DASHBOARD;
    case 'hr_manager': return ROUTES.HR_DASHBOARD;
    case 'admin':      return ROUTES.ADMIN_DASHBOARD;
    default:           return ROUTES.LOGIN;
  }
};
