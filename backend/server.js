// backend/server.js — RecruitaX Main Server
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from 'pg';

// Route modules
import authRoutes        from './routes/auth.js';
import jobsRoutes        from './routes/jobs.js';
import applicationsRoutes from './routes/applications.js';
import hrRoutes          from './routes/hr.js';
import candidatesRoutes  from './routes/candidates.js';

dotenv.config();

const { Pool } = pkg;
const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: [
    'http://localhost:5173',
    'https://recruitax-frontend.vercel.app',
    /\.vercel\.app$/,
  ],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── PostgreSQL Connection ─────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Make pool available to all routes via app.locals
app.locals.pool = pool;

// ── DB Initialization — Auto-create all tables ────────────────────────────────
const initDB = async () => {
  try {
    await pool.query(`
      -- OTP Records (existing)
      CREATE TABLE IF NOT EXISTS otp_records (
        email       TEXT PRIMARY KEY,
        otp         TEXT NOT NULL,
        expires_at  BIGINT NOT NULL
      );

      -- Users table (full auth)
      CREATE TABLE IF NOT EXISTS users (
        user_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name                TEXT NOT NULL,
        email               TEXT UNIQUE NOT NULL,
        password_hash       TEXT NOT NULL,
        role                TEXT NOT NULL CHECK (role IN ('candidate', 'hr_manager', 'admin')),
        phone               TEXT,
        bio                 TEXT,
        skills_profile      JSONB DEFAULT '[]',
        years_of_experience INTEGER DEFAULT 0,
        linkedin_url        TEXT,
        portfolio_url       TEXT,
        resume_url          TEXT,
        is_active           BOOLEAN DEFAULT true,
        created_at          TIMESTAMPTZ DEFAULT NOW(),
        updated_at          TIMESTAMPTZ DEFAULT NOW()
      );

      -- Jobs table
      CREATE TABLE IF NOT EXISTS jobs (
        job_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title           TEXT NOT NULL,
        description     TEXT NOT NULL,
        requirements    JSONB DEFAULT '[]',
        location        TEXT NOT NULL,
        type            TEXT NOT NULL,
        salary_min      INTEGER DEFAULT 0,
        salary_max      INTEGER DEFAULT 0,
        skills          JSONB DEFAULT '[]',
        deadline        DATE NOT NULL,
        ai_enabled      BOOLEAN DEFAULT true,
        nlp_weight      INTEGER DEFAULT 40,
        emotion_weight  INTEGER DEFAULT 30,
        voice_weight    INTEGER DEFAULT 30,
        status          TEXT DEFAULT 'active' CHECK (status IN ('active', 'closed', 'draft')),
        created_by      UUID REFERENCES users(user_id) ON DELETE CASCADE,
        created_at      TIMESTAMPTZ DEFAULT NOW(),
        updated_at      TIMESTAMPTZ DEFAULT NOW()
      );

      -- Applications table
      CREATE TABLE IF NOT EXISTS applications (
        application_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        job_id          UUID REFERENCES jobs(job_id) ON DELETE CASCADE,
        candidate_id    UUID REFERENCES users(user_id) ON DELETE CASCADE,
        status          TEXT DEFAULT 'pending' CHECK (status IN (
                          'pending', 'under_review', 'shortlisted',
                          'rejected', 'interview_scheduled'
                        )),
        is_shortlisted  BOOLEAN DEFAULT false,
        notes           TEXT,
        created_at      TIMESTAMPTZ DEFAULT NOW(),
        updated_at      TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(job_id, candidate_id)
      );
    `);

    console.log('✅ PostgreSQL connected — all tables initialized.');
  } catch (err) {
    console.error('❌ DB initialization error:', err.message);
  }
};

initDB();

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      version: '2.0.0',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

// ── Route Registration ────────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/jobs',         jobsRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/hr',           hrRoutes);
app.use('/api/candidates',   candidatesRoutes);

// Alias: /api/jobs/my-applications → /api/applications/my
app.get('/api/jobs/my-applications', (req, res, next) => {
  req.url = '/my';
  applicationsRoutes(req, res, next);
});

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` });
});

// ── Error Handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ message: 'Internal server error.' });
});

// ── Start Server (local only) ─────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 8000;
  app.listen(PORT, () => {
    console.log(`🚀 RecruitaX backend v2.0 running on http://localhost:${PORT}`);
    console.log(`   Auth:         POST /api/auth/login | /register`);
    console.log(`   Jobs:         GET/POST /api/jobs`);
    console.log(`   Applications: GET /api/applications/my`);
    console.log(`   HR:           GET /api/hr/dashboard`);
    console.log(`   Candidate:    GET /api/candidates/dashboard`);
  });
}

// Export for Vercel Serverless
export default app;
