// src/routes/AppRouter.tsx
import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';
import { getRoleDashboard } from '../constants/routes';

// Suspense fallback — RecruitaX dark loading screen
const PageLoader = () => (
  <div style={{
    minHeight: '100vh', background: 'var(--void)',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: '20px'
  }}>
    <img src="/logo.png" alt="RecruitaX" style={{ width: 60, height: 60, borderRadius: 12, objectFit: 'cover' }} />
    <p style={{ fontFamily: 'Sora, sans-serif', fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: 1 }}>
      Recruita<span style={{ color: 'var(--cyan)' }}>X</span>
    </p>
    <div style={{ width: 200, height: 2, background: 'rgba(var(--neutral-rgb),0.06)', borderRadius: 1, overflow: 'hidden' }}>
      <div style={{
        height: '100%', width: '60%', borderRadius: 1,
        background: 'linear-gradient(90deg, var(--primary), var(--cyan))',
        animation: 'none'
      }} />
    </div>
  </div>
);

// — PUBLIC —
const Landing          = lazy(() => import('../pages/public/Landing'));
// — AUTH —
const Login            = lazy(() => import('../pages/auth/Login'));
const Register         = lazy(() => import('../pages/auth/Register'));
const ForgotPassword   = lazy(() => import('../pages/auth/ForgotPassword'));
// — CANDIDATE —
const CandidateLayout  = lazy(() => import('../components/layout/CandidateLayout'));
const CandidateDash    = lazy(() => import('../pages/candidate/Dashboard'));
const JobListings      = lazy(() => import('../pages/candidate/JobListings'));
const JobDetail        = lazy(() => import('../pages/candidate/JobDetail'));
const MyApplications   = lazy(() => import('../pages/candidate/MyApplications'));
const MyInterviews     = lazy(() => import('../pages/candidate/MyInterviews'));
const LiveInterview    = lazy(() => import('../pages/candidate/LiveInterview'));
const PracticeInterview= lazy(() => import('../pages/candidate/PracticeInterview'));
const InterviewComplete= lazy(() => import('../pages/candidate/InterviewComplete'));
const ViewFeedback     = lazy(() => import('../pages/candidate/ViewFeedback'));
const Profile          = lazy(() => import('../pages/candidate/Profile'));
// — HR —
const HRLayout         = lazy(() => import('../components/layout/HRLayout'));
const HRDashboard      = lazy(() => import('../pages/hr/Dashboard'));
const ManageJobs       = lazy(() => import('../pages/hr/ManageJobs'));
const CreateJob        = lazy(() => import('../pages/hr/CreateJob'));
const EditJob          = lazy(() => import('../pages/hr/EditJob'));
const Leaderboard      = lazy(() => import('../pages/hr/Leaderboard'));
const CandidateReview  = lazy(() => import('../pages/hr/CandidateReview'));
const Candidates       = lazy(() => import('../pages/hr/Candidates'));
const Shortlisted      = lazy(() => import('../pages/hr/Shortlisted'));
const Analytics        = lazy(() => import('../pages/hr/Analytics'));
const ExportReports    = lazy(() => import('../pages/hr/ExportReports'));
// — ADMIN —
const AdminLayout      = lazy(() => import('../components/layout/AdminLayout'));
const AdminDashboard   = lazy(() => import('../pages/admin/Dashboard'));
const ManageUsers      = lazy(() => import('../pages/admin/ManageUsers'));
const Companies        = lazy(() => import('../pages/admin/Companies'));
const QuestionBank     = lazy(() => import('../pages/admin/QuestionBank'));
const AISettings       = lazy(() => import('../pages/admin/AISettings'));
const SystemMonitor    = lazy(() => import('../pages/admin/SystemMonitor'));

const RootRedirect = () => {
  const { isAuthenticated, user } = useAuthStore();
  if (isAuthenticated && user) return <Navigate to={getRoleDashboard(user.role)} replace />;
  return <Landing />;
};

export const AppRouter = () => (
  <Suspense fallback={<PageLoader />}>
    <Routes>
      {/* Public */}
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login"           element={<Login />} />
      <Route path="/register"        element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Candidate routes */}
      <Route path="/candidate" element={
        <ProtectedRoute>
          <RoleRoute role="candidate">
            <Suspense fallback={<PageLoader />}><CandidateLayout /></Suspense>
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"    element={<CandidateDash />} />
        <Route path="jobs"         element={<JobListings />} />
        <Route path="jobs/:id"     element={<JobDetail />} />
        <Route path="applications" element={<MyApplications />} />
        <Route path="interviews"   element={<MyInterviews />} />
        <Route path="interview/:id/complete" element={<InterviewComplete />} />
        <Route path="interview/:id/feedback" element={<ViewFeedback />} />
        <Route path="profile"      element={<Profile />} />
      </Route>

      {/* Live interview — NO layout wrapper */}
      <Route path="/candidate/interview/live/:id" element={
        <ProtectedRoute><RoleRoute role="candidate"><LiveInterview /></RoleRoute></ProtectedRoute>
      } />
      <Route path="/candidate/interview/practice" element={
        <ProtectedRoute><RoleRoute role="candidate"><PracticeInterview /></RoleRoute></ProtectedRoute>
      } />

      {/* HR routes */}
      <Route path="/hr" element={
        <ProtectedRoute>
          <RoleRoute role="hr_manager">
            <Suspense fallback={<PageLoader />}><HRLayout /></Suspense>
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"         element={<HRDashboard />} />
        <Route path="jobs"              element={<ManageJobs />} />
        <Route path="jobs/create"       element={<CreateJob />} />
        <Route path="jobs/:id/edit"     element={<EditJob />} />
        <Route path="jobs/:id/leaderboard" element={<Leaderboard />} />
        <Route path="candidates"        element={<Candidates />} />
        <Route path="candidates/:id"    element={<CandidateReview />} />
        <Route path="shortlisted"       element={<Shortlisted />} />
        <Route path="analytics"         element={<Analytics />} />
        <Route path="reports"           element={<ExportReports />} />
      </Route>

      {/* Admin routes */}
      <Route path="/admin" element={
        <ProtectedRoute>
          <RoleRoute role="admin">
            <Suspense fallback={<PageLoader />}><AdminLayout /></Suspense>
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"   element={<AdminDashboard />} />
        <Route path="users"       element={<ManageUsers />} />
        <Route path="companies"   element={<Companies />} />
        <Route path="questions"   element={<QuestionBank />} />
        <Route path="ai-settings" element={<AISettings />} />
        <Route path="monitor"     element={<SystemMonitor />} />
      </Route>

      {/* 404 fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense>
);
