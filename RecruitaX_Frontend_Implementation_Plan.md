# RecruitaX — Complete Frontend Implementation Plan
# Premium Dark Blue Minimalist Design
# Based on Approved Stitch Design Pages
# FYP 2026 — FAST NUCES Chiniot-Faisalabad Campus

---

## Tech Stack (from RecruitaX SRS)

| Layer | Technology | Version |
|---|---|---|
| Framework | React + Vite | React 18, Vite 5 |
| Language | TypeScript | 5.x strict mode |
| Styling | Tailwind CSS | v3.4 + custom CSS vars |
| Routing | React Router | v6.x |
| State | Zustand | 4.x |
| HTTP | Axios | 1.x |
| Forms | React Hook Form + Zod | RHF 7.x, Zod 3.x |
| Charts | Recharts | 2.x |
| Animation | Framer Motion | 11.x |
| Icons | Lucide React | 0.383.0 |
| Notifications | React Hot Toast | 2.x |
| Tables | TanStack Table | v8 |
| File Upload | React Dropzone | 14.x |
| Video Recording | MediaRecorder API | Browser native |
| TTS | Web Speech API | Browser native |
| PDF Export | jsPDF + html2canvas | Latest |
| Date/Time | Day.js | 1.x |

---

## Design Token Reference

```
Page background:   #030B18
Sidebar/inputs:    #070F1E
Card background:   #0D1626
Modals/dropdowns:  #111E30
Primary button:    #1B4FD8
Interactive:       #2563EB
AI Cyan:           #00D4FF  ← brand signature
Emotion Violet:    #818CF8
Text primary:      #E8F0FF
Text secondary:    #8BA3C7
Text muted:        #3D5A80
Success:           #10B981
Warning:           #F59E0B
Danger:            #EF4444
Fonts: Sora (headings) | DM Sans (body) | JetBrains Mono (data)
```

---

## Sprint 1 — Project Scaffold & Configuration

### 1.1 Initialize Project

```bash
npm create vite@latest recruitax-frontend -- --template react-ts
cd recruitax-frontend
npm install react-router-dom@6 zustand axios
npm install react-hook-form zod @hookform/resolvers
npm install recharts framer-motion lucide-react
npm install react-hot-toast @tanstack/react-table
npm install react-dropzone jspdf html2canvas dayjs
npm install -D tailwindcss postcss autoprefixer @types/node
npx tailwindcss init -p
```

### 1.2 tailwind.config.ts

```typescript
import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void:      '#030B18',
        deep:      '#070F1E',
        surface:   '#0D1626',
        elevated:  '#111E30',
        primary:   '#1B4FD8',
        interactive:'#2563EB',
        cyan:      '#00D4FF',
        violet:    '#818CF8',
        'text-primary':   '#E8F0FF',
        'text-secondary': '#8BA3C7',
        'text-muted':     '#3D5A80',
      },
      fontFamily: {
        sora:  ['Sora', 'sans-serif'],
        sans:  ['DM Sans', 'sans-serif'],
        mono:  ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        card: '16px',
        btn:  '10px',
      },
    },
  },
  plugins: [],
}
export default config
```

### 1.3 src/styles/globals.css

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@import url('https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=DM+Sans:wght@400;500&family=JetBrains+Mono:wght@600&display=swap');

:root {
  --void:        #030B18;
  --deep:        #070F1E;
  --surface:     #0D1626;
  --elevated:    #111E30;
  --border:      rgba(255,255,255,0.06);
  --border-hover:rgba(0,212,255,0.20);
  --primary:     #1B4FD8;
  --interactive: #2563EB;
  --cyan:        #00D4FF;
  --violet:      #818CF8;
  --success:     #10B981;
  --warning:     #F59E0B;
  --danger:      #EF4444;
  --text-primary:   #E8F0FF;
  --text-secondary: #8BA3C7;
  --text-muted:     #3D5A80;
}

body {
  background-color: var(--void);
  color: var(--text-primary);
  font-family: 'DM Sans', sans-serif;
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, h4, h5, h6 {
  font-family: 'Sora', sans-serif;
}

.font-mono, .score-text {
  font-family: 'JetBrains Mono', monospace;
}
```

### 1.4 src/styles/components.css

```css
/* Cards */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 24px;
  transition: border-color 200ms ease;
}
.card:hover { border-color: var(--border-hover); }

.card-glowing {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 24px;
  position: relative;
  overflow: hidden;
}
.card-glowing::before {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(0,212,255,0.3), transparent);
}
.card-glowing::after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: 0 0 40px rgba(0,212,255,0.04);
  border-radius: 16px;
  pointer-events: none;
}

/* Buttons */
.btn-primary {
  background: linear-gradient(135deg, #1B4FD8, #2563EB);
  color: #fff;
  border: none;
  border-radius: 10px;
  height: 44px;
  padding: 0 24px;
  font-family: 'DM Sans', sans-serif;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  transition: filter 150ms ease, transform 150ms ease;
}
.btn-primary:hover { filter: brightness(1.1); }
.btn-primary:active { transform: scale(0.98); }

.btn-ghost {
  background: transparent;
  border: 1px solid rgba(0,212,255,0.30);
  color: #00D4FF;
  border-radius: 10px;
  height: 44px;
  padding: 0 24px;
  font-family: 'DM Sans', sans-serif;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  transition: background 150ms ease;
}
.btn-ghost:hover { background: rgba(0,212,255,0.08); }

.btn-danger {
  background: rgba(239,68,68,0.10);
  border: 1px solid rgba(239,68,68,0.25);
  color: #EF4444;
  border-radius: 10px;
  height: 44px;
  padding: 0 24px;
  cursor: pointer;
}

.btn-success {
  background: rgba(16,185,129,0.10);
  border: 1px solid rgba(16,185,129,0.25);
  color: #10B981;
  border-radius: 10px;
  height: 44px;
  padding: 0 24px;
  cursor: pointer;
}

/* Badges */
.badge { display: inline-flex; align-items: center; gap: 5px;
         padding: 4px 12px; border-radius: 20px; font-size: 11px;
         font-weight: 600; letter-spacing: 0.5px; }
.badge-ai      { background: rgba(0,212,255,0.10); color: #00D4FF;
                 border: 1px solid rgba(0,212,255,0.25); }
.badge-success { background: rgba(16,185,129,0.10); color: #10B981;
                 border: 1px solid rgba(16,185,129,0.20); }
.badge-warning { background: rgba(245,158,11,0.10); color: #F59E0B;
                 border: 1px solid rgba(245,158,11,0.20); }
.badge-danger  { background: rgba(239,68,68,0.08); color: #EF4444;
                 border: 1px solid rgba(239,68,68,0.15); }
.badge-violet  { background: rgba(129,140,248,0.10); color: #818CF8;
                 border: 1px solid rgba(129,140,248,0.20); }

/* Inputs */
.input-dark {
  background: #070F1E;
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 10px;
  height: 44px;
  color: #E8F0FF;
  font-family: 'DM Sans', sans-serif;
  font-size: 14px;
  padding: 0 14px;
  width: 100%;
  transition: border-color 200ms ease, box-shadow 200ms ease;
}
.input-dark:focus {
  outline: none;
  border-color: rgba(0,212,255,0.50);
  box-shadow: 0 0 0 3px rgba(0,212,255,0.10);
}
.input-dark::placeholder { color: #3D5A80; }

/* Progress bars */
.progress-track {
  background: #070F1E; height: 6px; border-radius: 10px; overflow: hidden;
}
.progress-fill { height: 100%; border-radius: 10px;
                 transition: width 800ms ease; }
.progress-cyan   { background: #00D4FF; }
.progress-violet { background: #818CF8; }
.progress-blue   { background: #2563EB; }
.progress-green  { background: #10B981; }
.progress-amber  { background: #F59E0B; }
.progress-red    { background: #EF4444; }

/* Sidebar nav */
.sidebar-nav-item {
  display: flex; align-items: center; gap: 10px;
  padding: 0 12px; height: 44px; border-radius: 8px;
  font-size: 14px; font-weight: 500; color: #3D5A80;
  cursor: pointer; transition: all 200ms ease;
  border-left: 2px solid transparent;
}
.sidebar-nav-item:hover { background: rgba(255,255,255,0.03); color: #8BA3C7; }
.sidebar-nav-item.active {
  background: rgba(37,99,235,0.15);
  color: #60A5FA;
  border-left-color: #2563EB;
}

/* KPI card */
.kpi-card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 16px; padding: 20px;
  position: relative; overflow: hidden;
  border-left: 3px solid transparent;
}
```

### 1.5 Environment Variables (.env)

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
VITE_APP_NAME=RecruitaX
VITE_MAX_RECORDING_SECONDS=180
```

---

## Sprint 2 — Shared UI Components

### 2.1 ScoreRing.tsx

```typescript
interface ScoreRingProps {
  score: number;          // 0-100
  size?: number;          // px, default 100
  strokeWidth?: number;   // default 8
  label?: string;
  animated?: boolean;
}
// SVG circle with animated stroke-dasharray
// Color auto-selected by score range using getScoreColor()
// Center: score in JetBrains Mono, /100 muted, label below
```

### 2.2 CountdownTimer.tsx

```typescript
interface CountdownTimerProps {
  totalSeconds: number;
  onExpire: () => void;
  onWarning?: (secondsLeft: number) => void;  // called at 30s
  size?: number;  // default 160px
}
// SVG ring: cyan → amber (at 30s) → red (at 10s)
// CSS transition for color change (500ms smooth)
// Center: mm:ss JetBrains Mono 36px
// At <10s: pulsing red box-shadow on ring
// Calls onExpire() at 0
// useCountdown hook internally
```

### 2.3 ProgressBar.tsx

```typescript
interface ProgressBarProps {
  value: number;       // 0-100
  color: 'cyan' | 'violet' | 'blue' | 'green' | 'amber' | 'red';
  label?: string;
  showValue?: boolean;
  animated?: boolean;  // default true (animates on mount)
  height?: number;     // default 6px
}
```

### 2.4 ScoreBreakdownCard.tsx

```typescript
interface ScoreBreakdownCardProps {
  nlpScore: number;
  emotionScore: number;
  voiceScore: number;
  finalScore: number;
  nlpWeight?: number;      // default 50
  emotionWeight?: number;  // default 25
  voiceWeight?: number;    // default 25
}
// Layout: ScoreRing left (final) + 3 ProgressBars right
// Weight pills above each bar: "50%" navy pill
// NLP: cyan | Emotion: violet | Voice: blue
// Glowing card style
```

### 2.5 DataTable.tsx (TanStack Table v8)

```typescript
interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  loading?: boolean;
  onSort?: (column: string, direction: 'asc' | 'desc') => void;
  pagination?: { page: number; total: number; pageSize: number;
                 onPageChange: (page: number) => void };
  emptyMessage?: string;
  rowClassName?: (row: T) => string;
}
// Header: 12px uppercase, #3D5A80, letter-spacing 1px
// Row: 60px height, border-bottom var(--border)
// Hover: bg rgba(0,212,255,0.02) + translateX 2px (200ms)
// Loading: skeleton rows (shimmer animation)
// Pagination: dark style, active page #2563EB circle
```

### 2.6 VideoRecorder.tsx (MediaRecorder API)

```typescript
interface VideoRecorderProps {
  onRecordingComplete: (blob: Blob, duration: number) => void;
  timeLimit?: number;     // seconds, default 120
  questionIndex: number;
}
// forwardRef with: startRecording(), stopRecording(), pauseRecording()
// MediaRecorder: { video: true, audio: true, mimeType: 'video/webm' }
// Records into chunks array, assembles Blob on stop
// Shows RecordingIndicator (pulsing red dot + "REC") while recording
// Auto-stops on timeLimit
```

### 2.7 TTSPlayer.tsx (Web Speech API)

```typescript
interface TTSPlayerProps {
  text: string;
  onComplete: () => void;
  onStart?: () => void;
  autoPlay?: boolean;  // default true
}
// Uses window.speechSynthesis
// Selects English voice if available
// Shows: speaker icon + "Playing question..." + animated waveform bars
// 20 thin bars (3px wide, 2px gap) with varying heights animated
// Stops and calls onComplete when utterance ends
// cancel() on unmount
```

---

## Sprint 3 — Auth Pages

### 3.1 Landing.tsx (/)

```
LAYOUT: No sidebar. Full-page bg #030B18.

NAVBAR: Fixed 68px. Logo + center nav links + "Sign In" ghost + "Get Started" primary.
        bg rgba(3,11,24,0.80) backdrop-blur(12px).

HERO: 100vh centered.
  Background orbs: CSS radial-gradient circles (blue, cyan, violet — very faint).
  Top badge: "⬡ AI-Powered • 500+ Companies" — animated shimmer border.
  Headline: "Hire 10x Faster" / "with AI Intelligence" (gradient text).
    Framer Motion: each word y:30→0 stagger 0.1s.
  Subheadline: 18px #8BA3C7.
  CTA buttons: primary "Start Free Demo" + ghost "▶ Watch Overview".
  Stats row: 3 metrics with count-up animation.

FEATURES: bg #070F1E. 3-column card grid. Framer useInView on scroll.

HOW IT WORKS: 4-step flow. Animated connecting line on scroll.

STATS BAND: rgba(27,79,216,0.08) bg. 4 large count-up numbers.

FOOTER: bg #030B18.
```

### 3.2 Login.tsx (/login)

```
LAYOUT: 2 columns. Left 42% bg #070F1E | Right 58% bg #030B18. Full height.

LEFT: Logo + "Welcome Back." 44px Sora 700 + 3 feature lines + orb decoration.
  Framer: slideFromLeft animation.

RIGHT: 440px form, no card bg.
  Role pills: Candidate | HR Manager | Admin (3 pills, active = #2563EB border).
  Email + Password fields (icon inside left).
  "Forgot password?" right-aligned link.
  "Sign In" full-width 52px primary.
  Divider + Google/GitHub ghost buttons.
  Lock icon + "Secured with JWT" muted text.
  On success: authStore.login() → navigate to role dashboard.
  On fail: red toast "Invalid credentials."
  Framer: slideFromRight animation.
```

### 3.3 Register.tsx (/register)

```
LAYOUT: Centered max-width 500px. Glowing card.

Fields: First + Last Name (2 cols) | Email | Phone |
  Password (strength bar: 4 segments animated) | Confirm Password.
CV Upload: react-dropzone, dashed border rgba(0,212,255,0.20).
  On drop: show filename + green checkmark.
Terms checkbox (custom styled).
"Create Account" full-width 52px.
On success: toast + navigate /login.
Framer: fields slideUp stagger 60ms each.
```

---

## Sprint 4 — Interview Components & Live Interview

### 4.1 CameraPreview.tsx

```typescript
// Props: stream (MediaStream|null), showOverlay boolean
// <video> element with srcObject=stream, autoPlay, muted, playsInline
// FaceDetectionOverlay: SVG 4 corner L-brackets, #00D4FF, 12px legs
// "Face Detected ✓" green badge OR "Analyzing..." cyan pulsing
// Outer container: bg #020810, border rgba(0,212,255,0.15), 12px radius
```

### 4.2 MicLevelBars.tsx

```typescript
// 20 vertical bars, 3px wide, 2px gap
// Color: #2563EB active bars, #1E3A5F inactive
// Heights: array updated via requestAnimationFrame using AnalyserNode
// Simulates audio level visualization
// "Microphone Input" label above
```

### 4.3 LiveInterview.tsx (/candidate/interview/live/:id) ★ MOST CRITICAL ★

```
FULL-SCREEN. NO CandidateLayout. Custom layout.
bg: #020810. beforeunload warning. Router back button disabled.

HEADER BAR (56px, #070F1E, border-bottom rgba(0,212,255,0.10)):
  Left:   RecruitaX logo (small) | job title.
  Center: "Q{n} of {total}" + 7 dot indicators (filled cyan / empty #1E3A5F).
  Right:  RecordingIndicator (pulsing red dot + "REC") | session timer | "Secure Session".

THREE-PANEL MAIN (flex row, remaining height):

  LEFT (340px, #070F1E, border-right rgba(0,212,255,0.08)):
    "YOUR CAMERA" micro-label.
    CameraPreview (full-width, 4:3 ratio).
    Detection stats: Confidence % bar, Frames analyzed.
    MicLevelBars component.
    Controls: camera toggle, mic toggle, settings.

  CENTER (flex-1, 32px padding, flex-column justify-center):
    QuestionCard (glowing card, max-width 580px):
      "Question {n}" badge + TTSPlayer indicator (animated dots + speaker).
      Question text: 24px Sora 600 #E8F0FF, centered.
      "Speak clearly into your microphone." muted strip below.
    CountdownTimer (160px SVG ring, mt-32px, centered).
    Action buttons row:
      "← Previous" ghost disabled gray left.
      "Submit Answer" primary 52px 200px center.
      (Skip only visible in practice mode.)

  RIGHT (260px, #070F1E, border-left rgba(0,212,255,0.08)):
    QuestionChecklist (7 items: done=green, current=cyan pulse, locked=gray).
    Progress bar: {n}/7 cyan fill.
    AIStatusPanel ("Facial scanning...", "Audio processing...", "NLP pending").
    AI Tips card (bg #0D1626, "💡" + tip text).

BOTTOM STATUS BAR (32px, #020810, border-top rgba(255,255,255,0.03)):
  "End-to-end encrypted" left | "Q{n}/7 completed" center | "Do not close window" red right.

LOGIC FLOW:
  1. On mount: request camera + mic (getUserMedia).
  2. If denied: show PermissionGatePage.
  3. When granted: start CameraPreview stream.
  4. Fetch interview questions: GET /api/interviews/:id.
  5. Start InterviewSession: POST /api/interviews/:id/start → get sessionId.
  6. For each question:
     a. Set currentQuestion in interviewStore.
     b. TTSPlayer auto-plays question text.
     c. VideoRecorder starts automatically.
     d. CountdownTimer counts down from question.time_limit_secs.
  7. On "Submit Answer" OR timer expire:
     a. VideoRecorder.stopRecording() → Blob.
     b. POST /api/responses (multipart: session_id, question_id, video file).
     c. interviewStore.addResponse({ questionId, videoBlob, duration }).
     d. Advance to next question OR go to step 8.
  8. After last question: POST /api/interviews/:id/complete.
  9. Navigate to /candidate/interview/:id/complete.
```

### 4.4 PracticeInterview.tsx

```
Same as LiveInterview with these differences:
  - isPractice prop = true
  - Violet theme (#818CF8) everywhere instead of cyan
  - "PRACTICE MODE" banner in header (violet pill)
  - QuestionCard shows expandable "View Ideal Answer ▾" section
  - CountdownTimer uses violet (no color change at low time)
  - "Submit Answer" button: violet gradient
  - After each question: show mini score card inline (no redirect)
  - POST to /api/interviews/practice/complete (not scored)
  - After last question: show inline feedback panel, not redirect
  - Bottom bar: "Practice scores do not affect your ranking." violet text
  - No beforeunload warning
```

---

## Sprint 5 — Remaining Candidate Pages

### Dashboard.tsx — Key Sections

```
ROW 1 — HERO COUNTDOWN STRIP (full-width glowing card):
  Fetch GET /api/candidates/dashboard → { nextInterview, stats }.
  Show: "Your next interview is in" + CountdownTimer display (HH:MM:SS).
  Job title + company in #00D4FF Sora 16px.
  "Join Interview" primary + "Add to Calendar" ghost.

ROW 2 — 4 KPI CARDS:
  Data from dashboard API. Framer count-up on mount.
  Left accent borders: cyan, violet, blue, green.

ROW 3 — Two columns:
  Left: "My Interviews" list (3 rows, hover translateX 4px).
  Right: "Notifications" list (4 items, colored dots, "View all" link).

ROW 4 — 3 Quick Action cards:
  Profile card: CompletionProgressBar (85% cyan) inside.
```

### JobListings.tsx — Key Implementation

```
Filter state in URL params (useSearchParams) for shareability.
Server-side pagination: page, size, category, type, skills.
Job cards: hover translateY(-3px) + border-color rgba(0,212,255,0.20).
Salary range slider: RangeSlider component (2 handles).
AI Interview toggle: custom toggle switch (cyan when on).
"Load more" OR pagination at bottom.
```

### ViewFeedback.tsx — Key Implementation

```
GET /api/scores/candidate/:id/job/:id → { scores, breakdown, transcript }.
Header: ScoreRing animates on mount (stroke-dasharray 0 → value).
3 score cards: ProgressBar animates on mount.
Accordion (Framer AnimatePresence): per-question detail.
AI Insight box: bg rgba(0,212,255,0.05) + left border 2px #00D4FF.
Transcript per question: bg #070F1E, DM Sans 14px #8BA3C7.
```

---

## Sprint 6 — HR Pages

### Leaderboard.tsx — Key Implementation

```
GET /api/jobs/:id/leaderboard (paginated).
Top 3 rows: trophy icons (gold/silver/bronze) + colored left borders.
Score cells: ScoreMiniBar component (80px bar + number right).
Shortlist cutoff dashed line (Framer animate width 0→100% on mount).
Star icon toggle: PATCH /api/scores/candidate/:id/shortlist.
On star click: optimistic update + API call + revert on error.
Export CSV: POST /api/reports/export/csv → download via anchor tag.
```

### CreateJob.tsx — 4-Step Wizard

```
Step state: useState(1) from 1 to 4.
Step progress bar: line animates between steps (Framer motion width).

Step 1 — Job Details:
  React Hook Form + Zod schema.
  Skills TagInput component.
  AI Interview toggle row (cyan styled).
  Deadline: <input type="date"> styled dark.

Step 2 — Question Selection:
  GET /api/questions (all from bank).
  Checkbox list, group by category.
  Min 5, max 10 enforced — counter shows "7/10 selected".
  Selected questions list below (draggable order).

Step 3 — AI Weights:
  3 range sliders (NLP/Emotion/Voice).
  Live total validator: sum must = 100.
  Green pill "✓ 100% — Balanced" when valid.
  Red pill "✗ 95% — Adjust weights" when invalid.
  Formula box: dark bg, JetBrains Mono, shows formula.
  "Next" button disabled until weights = 100.

Step 4 — Review & Publish:
  Summary card showing all config.
  "Publish Job" primary button.
  POST /api/jobs → redirect to /hr/jobs on success.
```

### AISettings.tsx (Admin)

```
3 range inputs (NLP/Emotion/Voice), styled per color.
Live sum calculation: useEffect watching all 3 values.
Sum validator updates in real-time.
Live Example Calculator:
  3 number inputs (NLP, Emotion, Voice scores).
  On change: compute breakdown + final score instantly.
  Final score colored by score range.
PUT /api/ai-config/global on save.
"Reset to Defaults" → set all to (0.5, 0.25, 0.25).
```

---

## Sprint 7 — Admin Pages

### SystemMonitor.tsx

```
Auto-refresh: setInterval every 30 seconds.
"Updated {n}s ago" counter: setInterval every 1s.
Toggle: suspend/resume polling.
GET /api/admin/system/health → { uptime, cpu, memory, redis, db }.
GET /api/admin/system/logs (paginated, tab filter).
CPU/RAM: circular gauge using SVG (reuse ScoreRing with custom labels).
Service rows: left border colored by status (green/amber/red).
Error log table: severity filter tabs using useState.
```

---

## Sprint 8 — Animation Polish & WebSocket

### Global Framer Motion Polish

```
All pages:
  Wrap content in <motion.div variants={staggerContainer}>.
  Wrap each card in <motion.div variants={fadeInUp}>.
  Page transitions: AnimatePresence in AppRouter.

KPI numbers count-up:
  Framer animate(0 → value, { duration: 1.2 }).

Score rings:
  Animate stroke-dasharray from 0 to (score/100 * circumference).
  Duration: 1000ms, easing: 'easeOut'.

Progress bars:
  Animate width from 0% to {value}% on mount.
  Duration: 800ms per bar, stagger 150ms between bars.

Leaderboard rows:
  Animate x: 20 → 0, stagger 0.04s per row.

Modal: ScaleIn (scale 0.95 → 1 + opacity 0 → 1).

Sidebar nav active indicator: layoutId="activeNav" for smooth sliding.
```

### WebSocket Notifications

```typescript
// In notificationStore.ts
connectWebSocket: (userId: string) => {
  const ws = new WebSocket(`${import.meta.env.VITE_WS_URL}/ws/notifications/${userId}`);
  ws.onmessage = (event) => {
    const notification = JSON.parse(event.data);
    get().addNotification(notification);
    // Show toast if urgent type
    if (['shortlisted','interview_result'].includes(notification.type)) {
      toast.success(notification.message, { duration: 5000 });
    }
  };
  ws.onclose = () => set({ isConnected: false });
  ws.onopen = () => set({ isConnected: true });
  set({ ws });
};
```

---

## Route Protection Implementation

```typescript
// ProtectedRoute.tsx
export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
};

// RoleRoute.tsx
export const RoleRoute = ({ role, children }: { role: string; children: ReactNode }) => {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={`/${user.role.replace('_','-')}/dashboard`} replace />;
  return <>{children}</>;
};
```

---

## Lazy Loading (Performance)

```typescript
// App.tsx — all pages lazy loaded
const Landing = lazy(() => import('./pages/public/Landing'));
const Login = lazy(() => import('./pages/auth/Login'));
const CandidateDashboard = lazy(() => import('./pages/candidate/Dashboard'));
const LiveInterview = lazy(() => import('./pages/candidate/LiveInterview'));
// ... all pages

// Suspense fallback: full-page skeleton with RecruitaX logo center
```

---

## Key Utility Functions

```typescript
// src/utils/scoreHelpers.ts
export const getScoreColor = (score: number): string => {
  if (score >= 90) return '#10B981';
  if (score >= 70) return '#00D4FF';
  if (score >= 50) return '#F59E0B';
  return '#EF4444';
};

export const getScoreLabel = (score: number): string => {
  if (score >= 90) return 'Exceptional';
  if (score >= 70) return 'Strong';
  if (score >= 50) return 'Average';
  if (score >= 30) return 'Below Average';
  return 'Poor';
};

// src/utils/formatters.ts
export const formatDate = (date: string) => dayjs(date).format('MMM D, YYYY');
export const formatDuration = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
};
```

---

## Definition of Done per Page

```
□ bg is #030B18 (verified in browser)
□ Cards are #0D1626 (not white)
□ Cyan #00D4FF visible on AI elements
□ Sora font on all headings
□ JetBrains Mono on all score/metric numbers
□ All API calls connected (not mocked)
□ LoadingSkeleton shows during fetch
□ EmptyState shows when no data
□ Error toast on API failure
□ All Framer Motion animations working
□ TypeScript: tsc --noEmit passes
□ Zero console errors
```
