// backend/server.js — RecruitaX main entry point
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { initializeWebSocket } from './utils/websocket.js';
import { ensureLocalAIService } from './utils/localAIService.js';

dotenv.config();

// ── Database & Init ───────────────────────────────────────────────────────────
import pool from './db/pool.js';
import { initDB } from './db/init.js';

// ── Route Modules ─────────────────────────────────────────────────────────────
import authRoutes from './routes/auth.js';
import jobRoutes from './routes/jobs.js';
import interviewRoutes from './routes/interviews.js';
import responseRoutes from './routes/responses.js';
import candidateRoutes from './routes/candidates.js';
import scoreRoutes from './routes/scores.js';
import hrRoutes from './routes/hr.js';
import hrJobRoutes from './routes/hrJobs.js';
import notifRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import questionRoutes from './routes/questions.js';
import aiConfigRoutes from './routes/aiConfig.js';
import reportRoutes from './routes/reports.js';
import practiceRoutes from './routes/practice.js';
import healthRouter from './routes/health.js';
import mediaRoutes, { servePrivateUpload } from './routes/media.js';

const app = express();
// Set only to your reverse proxy's exact IP/CIDR, never blindly trust all
// forwarded addresses: authentication throttling depends on a trustworthy IP.
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY.split(',').map(value => value.trim()));
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' });
  next();
});

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:3000',
    process.env.FRONTEND_URL,
  ].filter(Boolean),
  credentials: true,
  exposedHeaders: ['Content-Disposition', 'X-Report-Row-Count'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Static Uploads ────────────────────────────────────────────────────────────
app.use('/uploads', servePrivateUpload);
app.use('/api/media', mediaRoutes);

// ── Health Check ──────────────────────────────────────────────────────────────
app.use('/health', healthRouter);

// ── Auth Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);

// ── Feature Routes ────────────────────────────────────────────────────────────
app.use('/api/jobs', jobRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/responses', responseRoutes);
app.use('/api/candidates', candidateRoutes);
app.use('/api/scores', scoreRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/hr/jobs', hrJobRoutes);
app.use('/api/notifications', notifRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/ai-config', aiConfigRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/practice', practiceRoutes);

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ detail: `Route ${req.method} ${req.path} not found.` });
});

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ detail: 'Uploaded file exceeds the size limit.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ detail: 'Invalid JSON body.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ detail: 'Request exceeds the size limit.' });
  if (err.status === 404) return res.status(404).json({ detail: 'File not found.' });
  console.error('[Unhandled Error]', err.message);
  res.status(500).json({ detail: 'Internal server error.' });
});

// ── WebSocket Server (real-time notifications) ────────────────────────────────
const httpServer = createServer(app);
initializeWebSocket(httpServer);

httpServer.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${process.env.PORT || 8000} is already in use. Stop the other backend process or set a different PORT in backend/.env.`);
  } else {
    console.error('HTTP server failed to start:', error.message);
  }
  process.exitCode = 1;
});

// ── Start Server ──────────────────────────────────────────────────────────────
const initAndStart = async () => {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
    }
    if (process.env.NODE_ENV === 'production') {
      if (!process.env.FRONTEND_URL?.startsWith('https://')) throw new Error('Production requires an HTTPS FRONTEND_URL.');
      if (process.env.SEED_DEMO_DATA === 'true') throw new Error('Demo seeding must be disabled in production.');
      if (!process.env.ANALYSIS_API_KEY || process.env.ANALYSIS_API_KEY.length < 32) throw new Error('Production requires ANALYSIS_API_KEY (32+ random characters).');
      if (process.env.VERCEL) throw new Error('Use a persistent Node host: this backend requires uploads, WebSockets and background analysis.');
    }
    await initDB();
  } catch (err) {
    console.error('Failed to initialise database:', err.message);
    process.exitCode = 1;
    await pool.end();
    return;
  }

  if (process.env.NODE_ENV !== 'test') {
    const PORT = process.env.PORT || 8000;
    httpServer.listen(PORT, () => {
      console.log(`🚀 RecruitaX backend running on http://localhost:${PORT}`);
      console.log(`🔌 WebSocket server ready at ws://localhost:${PORT}/ws/notifications/:userId`);
      const ai = ensureLocalAIService();
      if (ai.started) console.log('[ai] Starting local analysis service; model loading can take a few minutes.');
    });
  }
};

initAndStart();

// Export for Vercel Serverless
export default app;
