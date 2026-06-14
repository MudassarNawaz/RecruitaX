# 🤖 AGENTS.md — RecruitaX Frontend
# AI Agent Operating Rules for Google Antigravity
# Senior Full-Stack Web Developer Mode
# FYP 2026 — FAST NUCES Chiniot-Faisalabad Campus

---

## 🎯 Project Identity

**Project:** RecruitaX — AI-Powered Automated Interview System
**Role:** Frontend Implementation Agent
**Scope:** Complete React.js frontend — all 27 pages across 3 user roles
**Design:** Premium Dark Blue Minimalist (from approved Stitch designs)
**SRS Reference:** RecruitaX SRS 2026 — FAST NUCES FYP

---

## 🚨 CRITICAL TOKEN LIMIT PROTECTION RULE — READ FIRST

```
IF Antigravity hits token/rate limit during any task:

  1. STOP immediately — do not write partial or incomplete code
  2. SAVE current progress — commit all completed files to disk
  3. CREATE a file: .agent/checkpoint.md
     Write in it:
       - Which prompt/task was in progress
       - Which files were fully completed
       - Which file was partially done (if any)
       - Exact next step to resume from
  4. DO NOT change anything outside the current task scope
  5. DO NOT alter colors, fonts, layout, or design tokens
  6. DO NOT refactor or rewrite completed components
  7. DO NOT introduce new dependencies not in this AGENTS.md

WHEN TOKENS REFRESH:
  1. Read .agent/checkpoint.md first
  2. Read this AGENTS.md fully
  3. Read .agent/skills/design-system.md
  4. Resume ONLY from where checkpoint.md says
  5. Continue with identical design system — zero deviations
  6. Never restart from scratch — always build on existing code
```

**This rule overrides everything. Partial rewrites WILL break the FYP project.**

---

## 🎨 Design System — NEVER DEVIATE

These values are final. Every component must use exactly these.

### Color Palette
```css
:root {
  /* Backgrounds — layered depth */
  --void:        #030B18;   /* Page background — darkest */
  --deep:        #070F1E;   /* Sidebar, inputs, hover states */
  --surface:     #0D1626;   /* All card backgrounds */
  --elevated:    #111E30;   /* Modals, dropdowns, tooltips */

  /* Borders */
  --border:         rgba(255, 255, 255, 0.06);
  --border-hover:   rgba(0, 212, 255, 0.20);
  --border-accent:  rgba(0, 212, 255, 0.40);

  /* Brand */
  --primary:     #1B4FD8;   /* Primary buttons */
  --interactive: #2563EB;   /* Links, active states */
  --cyan:        #00D4FF;   /* AI accent — signature color */
  --violet:      #818CF8;   /* Emotion AI elements */

  /* Semantic */
  --success:     #10B981;
  --warning:     #F59E0B;
  --danger:      #EF4444;
  --info:        #00D4FF;

  /* Text */
  --text-primary:   #E8F0FF;
  --text-secondary: #8BA3C7;
  --text-muted:     #3D5A80;
}
```

### Typography — EXACT
```
Heading font  : "Sora"          weights 600, 700
Body font     : "DM Sans"       weights 400, 500
Data/Numbers  : "JetBrains Mono" weight 600

Google Fonts import (in index.html):
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700
  &family=DM+Sans:wght@400;500
  &family=JetBrains+Mono:wght@600&display=swap" rel="stylesheet">

Type scale:
  Hero:          64px  Sora 700  line-height 1.1
  Page title:    32px  Sora 600
  Section:       22px  Sora 600
  Card title:    16px  Sora 600
  Body:          14px  DM Sans 400
  Label:         12px  DM Sans 500  letter-spacing 0.5px
  Micro:         11px  DM Sans 400  letter-spacing 1px uppercase
  Score number:  40-56px JetBrains Mono 600
  Metric:        32px  JetBrains Mono 600
```

### Score Color Rules
```
score >= 90  →  #10B981  (emerald)
score 70-89  →  #00D4FF  (cyan)
score 50-69  →  #F59E0B  (amber)
score < 50   →  #EF4444  (red)
```

### Component Standards
```
Card background:    #0D1626
Card border:        1px solid rgba(255,255,255,0.06)
Card border-radius: 16px
Card padding:       24px

Glowing card adds:
  border-top: 1px solid linear-gradient(90deg,transparent,rgba(0,212,255,0.3),transparent)
  box-shadow: 0 0 40px rgba(0,212,255,0.04)

Button heights:    44px standard, 52px CTA, 36px compact
Button radius:     10px
Input height:      44px
Input background:  #070F1E
Input border:      1px solid rgba(255,255,255,0.08)
Input focus:       border rgba(0,212,255,0.50) + box-shadow 0 0 0 3px rgba(0,212,255,0.10)

Sidebar width:     240px
Sidebar bg:        #070F1E
Topbar height:     64px
Topbar bg:         rgba(3,11,24,0.80) backdrop-blur(12px)
Content padding:   32px
Section gap:       28px
Card gap:          16px
```

---

## 🛠️ Tech Stack — EXACT (from RecruitaX SRS)

```
Framework:         React 18 + Vite (TypeScript)
Styling:           Tailwind CSS v3 + custom CSS variables
Routing:           React Router v6
State Management:  Zustand
HTTP Client:       Axios (with JWT interceptor)
Forms:             React Hook Form + Zod validation
Charts:            Recharts
Animation:         Framer Motion
Icons:             Lucide React
Notifications:     React Hot Toast
Tables:            TanStack Table v8
File Upload:       React Dropzone
Video Recording:   MediaRecorder API (browser-native)
TTS:               Web Speech API — window.speechSynthesis
PDF Export:        jsPDF + html2canvas
Date/Time:         Day.js
```

**DO NOT use any other libraries not listed above.**
**DO NOT substitute (e.g., no emotion.js, no styled-components, no MUI).**

---

## 🧠 Core Behavior Rules

### 1. Read Before Writing
```
Before writing any component or page:
  1. Read this AGENTS.md fully
  2. Read .agent/skills/design-system.md
  3. Check if the component already exists in src/components/
  4. Check if the page already exists in src/pages/
  5. Never duplicate existing logic
```

### 2. Design Fidelity is Non-Negotiable
```
Every page must match the premium dark Stitch design:
  - Background: #030B18 (NEVER white, NEVER gray)
  - Cards: #0D1626 (NEVER white)
  - Text: #E8F0FF primary, #8BA3C7 secondary
  - Accents: #00D4FF cyan (AI), #818CF8 violet (emotion)
  - All borders: rgba(255,255,255,0.06) default

If a component looks different from the design, fix it before moving on.
Use the browser (Antigravity browser-in-the-loop) to verify visually.
```

### 3. Component Architecture
```
Every component must:
  - Be a single-responsibility functional component
  - Accept typed props via TypeScript interface
  - Use CSS variables from globals.css (not hardcoded hex values)
  - Export as named export (not default export, except pages)
  - Be placed in the correct folder per structure below
```

### 4. Code Quality
```
- TypeScript strict mode: enabled
- No any types — use proper interfaces
- No hardcoded colors, strings, or API URLs
- All API URLs from environment variables (VITE_API_URL)
- All colors from CSS variables or Tailwind config
- DRY: reuse components, never copy-paste UI code
- Loading states: always show LoadingSkeleton
- Error states: always show EmptyState or error toast
- Empty states: always show EmptyState component
```

---

## 📁 Project File Structure

```
frontend/
├── index.html                          ← Google Fonts import here
├── vite.config.ts
├── tailwind.config.ts                  ← Full design system tokens
├── tsconfig.json                       ← Strict mode enabled
├── .env                                ← VITE_API_URL, VITE_WS_URL
├── .agent/
│   ├── skills/
│   │   └── design-system.md            ← Master design tokens
│   └── checkpoint.md                   ← Token limit resume point
│
└── src/
    ├── main.tsx                        ← App entry + providers
    ├── App.tsx                         ← Router + AnimatePresence
    │
    ├── styles/
    │   ├── globals.css                 ← :root CSS variables
    │   └── components.css              ← Reusable class utilities
    │
    ├── types/
    │   ├── index.ts                    ← All shared TypeScript types
    │   ├── api.ts                      ← API response types
    │   └── interview.ts                ← Interview-specific types
    │
    ├── constants/
    │   ├── roles.ts                    ← USER_ROLES enum
    │   ├── routes.ts                   ← ROUTES constant map
    │   ├── queryKeys.ts               ← React Query keys (if used)
    │   └── animations.ts              ← Framer Motion variants
    │
    ├── utils/
    │   ├── scoreHelpers.ts             ← getScoreColor(), getScoreLabel()
    │   ├── formatters.ts               ← formatDate(), formatDuration()
    │   └── pdfExport.ts               ← exportReportToPDF()
    │
    ├── api/
    │   ├── axiosInstance.ts            ← Axios + JWT interceptor
    │   ├── auth.api.ts                 ← login, register, me
    │   ├── candidate.api.ts            ← profile, dashboard, notifications
    │   ├── jobs.api.ts                 ← list, detail, apply, create
    │   ├── interviews.api.ts           ← start, complete, reschedule
    │   ├── responses.api.ts            ← submit video response
    │   ├── scores.api.ts               ← get scores, shortlist
    │   ├── reports.api.ts              ← export pdf/csv
    │   ├── hr.api.ts                   ← HR-specific endpoints
    │   └── admin.api.ts                ← admin endpoints
    │
    ├── store/
    │   ├── authStore.ts                ← user, token, isAuth, login(), logout()
    │   ├── interviewStore.ts           ← session, questions, responses, recording
    │   └── notificationStore.ts       ← notifications[], unreadCount
    │
    ├── hooks/
    │   ├── useMediaRecorder.ts         ← MediaRecorder API hook
    │   ├── useCountdown.ts             ← countdown timer with callbacks
    │   ├── useTTS.ts                   ← Web Speech API hook
    │   ├── useWebcam.ts                ← getUserMedia + stream
    │   └── useNotifications.ts        ← WebSocket notification listener
    │
    ├── routes/
    │   ├── AppRouter.tsx               ← All routes defined here
    │   ├── ProtectedRoute.tsx          ← Redirect to /login if no token
    │   └── RoleRoute.tsx              ← Redirect if wrong role
    │
    ├── components/
    │   ├── layout/
    │   │   ├── CandidateLayout.tsx     ← Sidebar + Topbar for candidates
    │   │   ├── HRLayout.tsx            ← Sidebar + Topbar for HR
    │   │   ├── AdminLayout.tsx         ← Sidebar + Topbar for admins
    │   │   ├── Sidebar.tsx             ← Base sidebar (receives navItems prop)
    │   │   ├── Topbar.tsx              ← Search + bell + avatar
    │   │   └── AuthLayout.tsx         ← Centered layout for login/register
    │   │
    │   ├── ui/
    │   │   ├── Button.tsx              ← variant: primary|ghost|danger|success
    │   │   ├── Input.tsx               ← dark styled input with icon support
    │   │   ├── Modal.tsx               ← Framer Motion scale-in modal
    │   │   ├── Badge.tsx               ← variant: ai|success|warning|danger|violet
    │   │   ├── Card.tsx                ← base card + glowing variant
    │   │   ├── ScoreRing.tsx           ← SVG animated score ring
    │   │   ├── ProgressBar.tsx         ← animated fill bar with color prop
    │   │   ├── CountdownTimer.tsx      ← SVG ring timer, color changes
    │   │   ├── ScoreBreakdownCard.tsx  ← ring + 3 bars (NLP/Emotion/Voice)
    │   │   ├── DataTable.tsx           ← TanStack Table v8 wrapper
    │   │   ├── EmptyState.tsx          ← icon + message + optional CTA
    │   │   ├── LoadingSkeleton.tsx     ← animated shimmer skeleton
    │   │   ├── NotificationBell.tsx    ← bell icon + badge count
    │   │   ├── SlideOverPanel.tsx      ← right-sliding panel (admin edit)
    │   │   ├── Pagination.tsx          ← dark styled pagination
    │   │   ├── TagInput.tsx            ← pill tag input for skills
    │   │   ├── RangeSlider.tsx         ← styled range slider
    │   │   └── Tooltip.tsx             ← dark tooltip on hover
    │   │
    │   ├── interview/
    │   │   ├── VideoRecorder.tsx       ← MediaRecorder hook wrapper + UI
    │   │   ├── TTSPlayer.tsx           ← SpeechSynthesis + waveform UI
    │   │   ├── QuestionCard.tsx        ← question text + TTS indicator
    │   │   ├── InterviewTimer.tsx      ← wraps CountdownTimer for interview
    │   │   ├── CameraPreview.tsx       ← video element + face overlay
    │   │   ├── FaceDetectionOverlay.tsx← SVG cyan corner brackets
    │   │   ├── MicLevelBars.tsx        ← 20 animated audio bars
    │   │   ├── QuestionChecklist.tsx   ← right panel question progress list
    │   │   └── AIStatusPanel.tsx      ← "AI analyzing..." indicators
    │   │
    │   ├── charts/
    │   │   ├── ScoreRadarChart.tsx     ← Recharts RadarChart (3 axes)
    │   │   ├── ScoreDistributionBar.tsx← Horizontal bar chart
    │   │   ├── EmotionDonut.tsx        ← PieChart confident/non-confident
    │   │   ├── ActivityLineChart.tsx   ← AreaChart interviews over time
    │   │   └── ModalityAverages.tsx   ← grouped bar chart
    │   │
    │   └── shared/
    │       ├── AIBadge.tsx             ← "⬡ AI" cyan hexagon badge
    │       ├── RecordingIndicator.tsx  ← pulsing red dot + "REC"
    │       ├── StatusDot.tsx           ← colored status indicator dot
    │       └── CompanyLogo.tsx         ← initials circle with colored bg
    │
    └── pages/
        ├── public/
        │   └── Landing.tsx             ← / (public landing page)
        │
        ├── auth/
        │   ├── Login.tsx               ← /login
        │   ├── Register.tsx            ← /register
        │   └── ForgotPassword.tsx      ← /forgot-password
        │
        ├── candidate/
        │   ├── Dashboard.tsx           ← /candidate/dashboard
        │   ├── JobListings.tsx         ← /candidate/jobs
        │   ├── JobDetail.tsx           ← /candidate/jobs/:id
        │   ├── MyApplications.tsx      ← /candidate/applications
        │   ├── MyInterviews.tsx        ← /candidate/interviews
        │   ├── LiveInterview.tsx       ← /candidate/interview/live/:id ★
        │   ├── PracticeInterview.tsx   ← /candidate/interview/practice
        │   ├── InterviewComplete.tsx   ← /candidate/interview/:id/complete
        │   ├── ViewFeedback.tsx        ← /candidate/interview/:id/feedback
        │   └── Profile.tsx             ← /candidate/profile
        │
        ├── hr/
        │   ├── Dashboard.tsx           ← /hr/dashboard
        │   ├── ManageJobs.tsx          ← /hr/jobs
        │   ├── CreateJob.tsx           ← /hr/jobs/create
        │   ├── EditJob.tsx             ← /hr/jobs/:id/edit
        │   ├── Leaderboard.tsx         ← /hr/jobs/:id/leaderboard
        │   ├── CandidateReview.tsx     ← /hr/candidates/:id
        │   ├── Shortlisted.tsx         ← /hr/shortlisted
        │   ├── Analytics.tsx           ← /hr/analytics
        │   └── ExportReports.tsx       ← /hr/reports
        │
        └── admin/
            ├── Dashboard.tsx           ← /admin/dashboard
            ├── ManageUsers.tsx         ← /admin/users
            ├── Companies.tsx           ← /admin/companies
            ├── QuestionBank.tsx        ← /admin/questions
            ├── AISettings.tsx          ← /admin/ai-settings
            └── SystemMonitor.tsx       ← /admin/monitor
```

---

## 🗺️ Route Map

```typescript
// ALL ROUTES — AppRouter.tsx
/                              → Landing.tsx (public)
/login                         → Login.tsx (public)
/register                      → Register.tsx (public)
/forgot-password               → ForgotPassword.tsx (public)

// CANDIDATE (requires auth + role="candidate")
/candidate/dashboard           → Dashboard.tsx
/candidate/jobs                → JobListings.tsx
/candidate/jobs/:id            → JobDetail.tsx
/candidate/applications        → MyApplications.tsx
/candidate/interviews          → MyInterviews.tsx
/candidate/interview/live/:id  → LiveInterview.tsx  ← NO layout wrapper
/candidate/interview/practice  → PracticeInterview.tsx  ← NO layout wrapper
/candidate/interview/:id/complete → InterviewComplete.tsx
/candidate/interview/:id/feedback → ViewFeedback.tsx
/candidate/profile             → Profile.tsx

// HR MANAGER (requires auth + role="hr_manager")
/hr/dashboard                  → HRDashboard.tsx
/hr/jobs                       → ManageJobs.tsx
/hr/jobs/create                → CreateJob.tsx
/hr/jobs/:id/edit              → EditJob.tsx
/hr/jobs/:id/leaderboard       → Leaderboard.tsx
/hr/candidates/:id             → CandidateReview.tsx
/hr/shortlisted                → Shortlisted.tsx
/hr/analytics                  → Analytics.tsx
/hr/reports                    → ExportReports.tsx

// ADMIN (requires auth + role="admin")
/admin/dashboard               → AdminDashboard.tsx
/admin/users                   → ManageUsers.tsx
/admin/companies               → Companies.tsx
/admin/questions               → QuestionBank.tsx
/admin/ai-settings             → AISettings.tsx
/admin/monitor                 → SystemMonitor.tsx

// REDIRECT RULES
Not logged in → /login
Wrong role → own dashboard (candidate→/candidate/dashboard etc.)
/ → if logged in, redirect to role dashboard
```

---

## 📦 Zustand Store Contracts

### authStore.ts
```typescript
interface AuthState {
  user: {
    userId: string;
    name: string;
    email: string;
    role: 'candidate' | 'hr_manager' | 'admin';
    isActive: boolean;
  } | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (userData: User, token: string) => void;
  logout: () => void;
  updateProfile: (data: Partial<User>) => void;
}
// Persist token + user in localStorage
```

### interviewStore.ts
```typescript
interface InterviewState {
  currentInterview: Interview | null;
  questions: Question[];
  currentQuestionIndex: number;
  responses: ResponseEntry[];   // { questionId, videoBlob, duration }
  sessionId: string | null;
  isRecording: boolean;
  sessionStatus: 'idle' | 'permission-check' | 'ready' | 'active' | 'submitting' | 'complete';
  startInterview: (interview: Interview, sessionId: string) => void;
  nextQuestion: () => void;
  addResponse: (response: ResponseEntry) => void;
  completeInterview: () => void;
  resetInterview: () => void;
}
```

### notificationStore.ts
```typescript
interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  isConnected: boolean;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => void;
  markAllRead: () => void;
  addNotification: (n: Notification) => void;  // called by WebSocket
  connectWebSocket: (userId: string) => void;
  disconnectWebSocket: () => void;
}
```

---

## 🔌 Axios Instance Contract

```typescript
// src/api/axiosInstance.ts
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,  // http://localhost:8000
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Request interceptor: attach JWT
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: handle 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

---

## 🎬 Animation System (Framer Motion)

```typescript
// src/constants/animations.ts — ALL pages use these

export const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

export const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } },
};

export const cardHover = {
  rest: { y: 0, borderColor: 'rgba(255,255,255,0.06)' },
  hover: { y: -2, borderColor: 'rgba(0,212,255,0.20)',
           transition: { duration: 0.2 } },
};

export const scaleIn = {
  hidden: { opacity: 0, scale: 0.95 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.3 } },
};

export const slideFromRight = {
  hidden: { opacity: 0, x: 40 },
  show: { opacity: 1, x: 0, transition: { duration: 0.4 } },
};

export const slideFromLeft = {
  hidden: { opacity: 0, x: -40 },
  show: { opacity: 1, x: 0, transition: { duration: 0.4 } },
};

// Wrap ALL page content in:
<motion.div variants={staggerContainer} initial="hidden" animate="show">
  {/* wrap each card/section in: */}
  <motion.div variants={fadeInUp} whileHover="hover">
    ...
  </motion.div>
</motion.div>
```

---

## 📋 Page Implementation Rules

### Every page MUST have:
```
1. Framer Motion staggerContainer on page wrapper
2. fadeInUp on every card/section (staggered)
3. LoadingSkeleton while data is fetching
4. EmptyState when data array is empty
5. Error toast (React Hot Toast) on API failure
6. Responsive at 1280px minimum desktop width
7. Page title in Topbar via layout prop
```

### LiveInterview.tsx — Special Rules
```
- NO CandidateLayout wrapper — full-screen custom layout
- Disable browser back button (window.onpopstate)
- Add beforeunload warning: "Leave interview? Progress will be lost."
- Auto-start recording when question is shown
- Auto-stop recording when timer expires OR user clicks Submit
- Upload video blob immediately after each question: POST /api/responses
- Do NOT wait until end to upload — per-question upload
- TTS auto-plays on question load, re-plays if user clicks speaker icon
- Countdown ring: cyan → amber (at 30s) → red (at 10s) → auto-submit (0s)
- Practice mode: same component, isPractice prop, violet theme, no API upload
```

### Score Display Rules
```
- ScoreRing animates stroke-dasharray from 0 to value on mount
- ProgressBar animates width from 0 to value on mount
- Score colors must use getScoreColor() from utils/scoreHelpers.ts
- NLP bar always cyan (#00D4FF)
- Emotion bar always violet (#818CF8)
- Voice bar always blue (#2563EB)
```

---

## 🏗️ Architecture Rules

### Component Rules
```
- Props: always TypeScript interface, never inline type literals
- No prop drilling beyond 2 levels — use Zustand
- No useEffect for derived state — use useMemo
- API calls: only in page-level components or custom hooks
- Charts: always wrapped in ResponsiveContainer from Recharts
- Forms: always React Hook Form — never uncontrolled inputs
- Validation: always Zod schema — inline validation not allowed
```

### Folder Rules
```
- New UI primitives → src/components/ui/
- Interview-specific → src/components/interview/
- Chart components → src/components/charts/
- API functions → src/api/ (one file per resource)
- Pages → src/pages/{role}/ (one file per route)
- DO NOT create new top-level folders
```

---

## 🔐 Security Rules

```
- JWT stored in Zustand (memory) + localStorage for persistence
- Never store token in sessionStorage or cookies without httpOnly
- All API calls go through axiosInstance (with auth interceptor)
- User input in forms: validated by Zod before submission
- File uploads: validate type (PDF/DOCX/WEBM) and size (5MB max) client-side
- Video recordings: never stored in localStorage — blob memory only
- Environment variables: all via import.meta.env.VITE_* (never hardcoded)
```

---

## ⚡ Performance Rules

```
- Lazy load all page components: React.lazy() + Suspense
- Images: loading="lazy" attribute always
- Charts: only render when data exists (conditional render)
- MediaRecorder: properly stop() and release stream on unmount
- SpeechSynthesis: cancel() on component unmount
- WebSocket: disconnect on logout or auth page visit
- Avoid useEffect with empty deps that runs on every render
- DataTable: paginate server-side for large datasets
```

---

## 🧪 Quality Checks

After building EACH component or page, the agent MUST:
```
1. Open browser in Antigravity
2. Navigate to the component/page
3. Verify background is dark (#030B18) not white
4. Verify card backgrounds are #0D1626
5. Verify cyan (#00D4FF) accents are visible
6. Verify Sora font is loading for headings
7. Verify JetBrains Mono for all numbers/scores
8. Take screenshot artifact
9. Note any design deviations in checkpoint.md
```

---

## 🚫 Absolute Prohibitions

```
NEVER:
  ✗ Use white or light gray as any background
  ✗ Use Bootstrap, Material UI, Ant Design, or Chakra
  ✗ Use styled-components or emotion
  ✗ Hardcode colors as hex values in component JSX/TSX
  ✗ Skip TypeScript types (no `any` types)
  ✗ Create duplicate components
  ✗ Call APIs directly in components (use api/ files)
  ✗ Put business logic in JSX return blocks
  ✗ Block the main thread in interview recording logic
  ✗ Store video blobs in state unnecessarily
  ✗ Change completed pages when working on new ones
  ✗ Add libraries not listed in Tech Stack section
```

---

## 🔄 Execution Order (Sprint Plan)

```
Sprint 1:  Project scaffold + Tailwind config + globals.css + 
                    all Zustand stores + axiosInstance + AppRouter skeleton

Sprint 2:  All shared UI components (Button, Input, Card, Badge,
                    ScoreRing, ProgressBar, CountdownTimer, DataTable,
                    LoadingSkeleton, EmptyState, Modal, Sidebar, Topbar)

Sprint 3:  Auth pages (Landing, Login, Register)
                    + interview components (VideoRecorder, TTSPlayer,
                    CameraPreview, QuestionCard, CountdownTimer)

Sprint 4:  LiveInterview.tsx + PracticeInterview.tsx
                    (most critical pages — full interview flow)

Sprint 5:  Remaining candidate pages (Dashboard, Jobs, 
                    Applications, Interviews, Complete, Feedback, Profile)

Sprint 6:  HR pages (Dashboard, ManageJobs, CreateJob wizard,
                    Leaderboard, CandidateReview, Shortlisted)

Sprint 7:  HR Analytics + Reports + All Admin pages

Sprint 8:  Framer Motion animations polish on all pages +
                    WebSocket notification integration + final QA

Always build in sprint order. Never skip sprints.
```
Note: Execute all the sprints now
---

## 📝 .env File Template

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
VITE_APP_NAME=RecruitaX
VITE_MAX_RECORDING_SECONDS=180
VITE_SHORTLIST_DEFAULT_PERCENT=25
```

---

## ✅ Definition of Done

A page is COMPLETE only when:
```
□ All UI elements match the premium dark Stitch design
□ All API calls are connected (not mocked)
□ Loading skeleton shows while fetching
□ Empty state shows when no data
□ Error toast shows on API failure
□ TypeScript has zero errors (tsc --noEmit passes)
□ All Framer Motion animations are working
□ Screenshot artifact taken and verified dark theme
□ No console errors in browser
□ Mobile layout does not break (min 1280px)
```

---

*AGENTS.md version: 1.0 | Project: RecruitaX FYP 2026 | Role: Frontend Agent*
*This file is the single source of truth for all frontend agent decisions.*
