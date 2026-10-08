// backend/db/init.js — creates all tables on startup (one query per statement)
import pool from './pool.js';

// Each entry is a single DDL statement — pg requires one statement per query() call
export const CREATE_STATEMENTS = [
  // 1. One-time password-reset credentials. Only hashes are persisted.
  `CREATE TABLE IF NOT EXISTS password_reset_requests (
    email                    TEXT PRIMARY KEY,
    otp_hash                 TEXT,
    otp_expires_at           TIMESTAMPTZ,
    attempts                 INTEGER NOT NULL DEFAULT 0,
    last_sent_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reset_token_hash         TEXT,
    reset_token_expires_at   TIMESTAMPTZ,
    used_at                  TIMESTAMPTZ
  )`,

  // 2. Users
  `CREATE TABLE IF NOT EXISTS users (
    user_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          TEXT NOT NULL,
    email         TEXT UNIQUE NOT NULL,
    phone         TEXT,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'candidate'
                  CHECK (role IN ('candidate','hr_manager','admin')),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 3. Candidate profiles (1-to-1 with users)
  `CREATE TABLE IF NOT EXISTS candidate_profiles (
    user_id             UUID PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    skills_profile      JSONB    NOT NULL DEFAULT '[]',
    years_of_experience INTEGER NOT NULL DEFAULT 0,
    linkedin_url        TEXT,
    portfolio_url       TEXT,
    headline            TEXT,
    bio                 TEXT,
    resume_url          TEXT,
    profile_photo_url   TEXT
  )`,

  // 4. Companies
  `CREATE TABLE IF NOT EXISTS companies (
    company_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT NOT NULL,
    email      TEXT,
    industry   TEXT,
    size       TEXT,
    status     TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 5. Jobs
  `CREATE TABLE IF NOT EXISTS jobs (
    job_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hr_id          UUID NOT NULL REFERENCES users(user_id),
    company_id     UUID REFERENCES companies(company_id),
    title          TEXT NOT NULL,
    description    TEXT NOT NULL,
    requirements   JSONB    NOT NULL DEFAULT '[]',
    location       TEXT NOT NULL,
    type           TEXT NOT NULL DEFAULT 'Full-time',
    salary_min     INTEGER NOT NULL DEFAULT 0,
    salary_max     INTEGER NOT NULL DEFAULT 0,
    skills         JSONB    NOT NULL DEFAULT '[]',
    deadline       DATE,
    ai_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
    status         TEXT NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active','closed','draft')),
    nlp_weight     NUMERIC(5,2) NOT NULL DEFAULT 50,
    emotion_weight NUMERIC(5,2) NOT NULL DEFAULT 25,
    voice_weight   NUMERIC(5,2) NOT NULL DEFAULT 25,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 6. Applications
  `CREATE TABLE IF NOT EXISTS applications (
    application_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id         UUID NOT NULL REFERENCES jobs(job_id),
    candidate_id   UUID NOT NULL REFERENCES users(user_id),
    status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','under_review','shortlisted','selected','rejected','interview_scheduled')),
    applied_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    interview_approved_at TIMESTAMPTZ,
    interview_approved_by UUID REFERENCES users(user_id),
    UNIQUE(job_id, candidate_id)
  )`,

  // 7. Questions bank
  `CREATE TABLE IF NOT EXISTS questions (
    question_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_text   TEXT NOT NULL,
    model_answer    TEXT NOT NULL DEFAULT '',
    category        TEXT NOT NULL DEFAULT 'General',
    difficulty      TEXT NOT NULL DEFAULT 'MEDIUM'
                    CHECK (difficulty IN ('EASY','MEDIUM','HARD')),
    time_limit_secs INTEGER NOT NULL DEFAULT 120,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // A Candidate/HR account is created only after the applicant proves they own
  // the address. Pending sign-ups are not users and never appear in admin lists.
  `CREATE TABLE IF NOT EXISTS registration_verifications (
    email                    TEXT PRIMARY KEY,
    name                     TEXT NOT NULL,
    phone                    TEXT,
    password_hash            TEXT NOT NULL,
    role                     TEXT NOT NULL CHECK (role IN ('candidate','hr_manager')),
    otp_hash                 TEXT NOT NULL,
    otp_expires_at           TIMESTAMPTZ NOT NULL,
    attempts                 INTEGER NOT NULL DEFAULT 0,
    last_sent_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 7b. A job-specific interview blueprint. Question rows are immutable once an
  // interview uses them, so editing a job cannot rewrite the answer key for an
  // interview that has already taken place.
  `CREATE TABLE IF NOT EXISTS job_questions (
    job_id      UUID NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES questions(question_id),
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (job_id, question_id),
    UNIQUE (job_id, position)
  )`,

  // 8. Interviews
  `CREATE TABLE IF NOT EXISTS interviews (
    interview_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID REFERENCES applications(application_id),
    job_id         UUID NOT NULL REFERENCES jobs(job_id),
    candidate_id   UUID NOT NULL REFERENCES users(user_id),
    status         TEXT NOT NULL DEFAULT 'scheduled'
                   CHECK (status IN ('scheduled','in_progress','completed','cancelled')),
    scheduled_at   TIMESTAMPTZ,
    completed_at   TIMESTAMPTZ,
    session_id     TEXT UNIQUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // Browser-reported observations only; never inputs to AI scores or decisions.
  `CREATE TABLE IF NOT EXISTS interview_session_events (
    interview_id UUID NOT NULL REFERENCES interviews(interview_id) ON DELETE CASCADE,
    event_id UUID NOT NULL,
    session_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms BETWEEN 0 AND 86400000),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (interview_id, event_id)
  )`,

  // 9. Interview ↔ Question join table
  `CREATE TABLE IF NOT EXISTS interview_questions (
    interview_id UUID NOT NULL REFERENCES interviews(interview_id) ON DELETE CASCADE,
    question_id  UUID NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
    position     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (interview_id, question_id)
  )`,

  // 10. Video responses
  `CREATE TABLE IF NOT EXISTS responses (
    response_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    interview_id UUID NOT NULL REFERENCES interviews(interview_id),
    question_id  UUID NOT NULL REFERENCES questions(question_id),
    candidate_id UUID NOT NULL REFERENCES users(user_id),
    video_url    TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 11. AI Scores
  `CREATE TABLE IF NOT EXISTS scores (
    score_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    interview_id    UUID UNIQUE NOT NULL REFERENCES interviews(interview_id),
    candidate_id    UUID NOT NULL REFERENCES users(user_id),
    job_id          UUID NOT NULL REFERENCES jobs(job_id),
    nlp_score       NUMERIC(5,2) NOT NULL DEFAULT 0,
    emotion_score   NUMERIC(5,2) NOT NULL DEFAULT 0,
    voice_score     NUMERIC(5,2) NOT NULL DEFAULT 0,
    aggregate_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    final_score     NUMERIC(5,2) NOT NULL DEFAULT 0,
    rank            INTEGER,
    is_shortlisted  BOOLEAN NOT NULL DEFAULT FALSE,
    generated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 12. Notifications
  `CREATE TABLE IF NOT EXISTS notifications (
    notif_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    type       TEXT NOT NULL DEFAULT 'general',
    message    TEXT NOT NULL,
    sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    action_url TEXT
  )`,

  // 13. AI Config — no FK to jobs; job_id=NULL means global config
  `CREATE TABLE IF NOT EXISTS ai_config (
    config_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id         UUID UNIQUE,
    nlp_weight     NUMERIC(5,2) NOT NULL DEFAULT 50,
    emotion_weight NUMERIC(5,2) NOT NULL DEFAULT 25,
    voice_weight   NUMERIC(5,2) NOT NULL DEFAULT 25,
    shortlist_pct  NUMERIC(5,2) NOT NULL DEFAULT 30,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  // 14. Analysis jobs — tracks the async AI pipeline per interview so a failed
  //     or interrupted run is visible and retryable instead of silently lost.
  `CREATE TABLE IF NOT EXISTS analysis_jobs (
    run_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    interview_id UUID UNIQUE NOT NULL REFERENCES interviews(interview_id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued','running','completed','failed')),
    stage        TEXT,
    progress     NUMERIC(5,2) NOT NULL DEFAULT 0,
    attempts     INTEGER NOT NULL DEFAULT 0,
    error        TEXT,
    started_at   TIMESTAMPTZ,
    finished_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

// Idempotent migrations — run on every boot so existing databases pick up the
// AI-analysis columns without losing data. Each entry is one statement.
export const MIGRATION_STATEMENTS = [
  `ALTER TABLE ai_config ADD COLUMN IF NOT EXISTS analysis_settings JSONB NOT NULL DEFAULT '{}'::jsonb`,
  `ALTER TABLE scores ALTER COLUMN emotion_score DROP NOT NULL`,
  `ALTER TABLE scores ALTER COLUMN voice_score DROP NOT NULL`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique ON users (google_sub) WHERE google_sub IS NOT NULL`,
  // ── authentication ──────────────────────────────────────────────────────
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT`,
  `ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS profile_photo_url TEXT`,
  `ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS headline TEXT`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS interview_approved_at TIMESTAMPTZ`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS interview_approved_by UUID REFERENCES users(user_id)`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(user_id)`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS review_source TEXT`,
  `ALTER TABLE applications ADD COLUMN IF NOT EXISTS decision_reason TEXT`,
  `ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check`,
  `ALTER TABLE applications ADD CONSTRAINT applications_status_check
     CHECK (status IN ('pending','under_review','shortlisted','selected','rejected','interview_scheduled'))`,
  // Old manual shortlists produced this notification; automatic shortlists did
  // not. Preserve that evidence without inventing an actor or decision time.
  `UPDATE applications a SET review_source='legacy_hr'
     FROM jobs j WHERE a.job_id=j.job_id AND a.status='shortlisted' AND a.review_source IS NULL
       AND EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=a.candidate_id
         AND n.type='shortlisted'
         AND n.message='Congratulations! You have been shortlisted for ' || j.title || '.')`,
  `UPDATE applications SET status='under_review', updated_at=NOW()
     WHERE status='shortlisted' AND review_source IS NULL`,
  `UPDATE scores s SET is_shortlisted=(a.status='shortlisted')
     FROM applications a WHERE a.job_id=s.job_id AND a.candidate_id=s.candidate_id
       AND s.is_shortlisted IS DISTINCT FROM (a.status='shortlisted')`,
  `CREATE TABLE IF NOT EXISTS job_questions (
     job_id UUID NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
     question_id UUID NOT NULL REFERENCES questions(question_id),
     position INTEGER NOT NULL DEFAULT 0,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     PRIMARY KEY (job_id, question_id),
     UNIQUE (job_id, position)
   )`,
  `CREATE INDEX IF NOT EXISTS job_questions_job_position_idx ON job_questions (job_id, position)`,
  // Before HR approval existed, applying auto-created scheduled interviews. They
  // have no approval marker, so reset only those legacy invitations to pending.
  `UPDATE interviews iv SET status='cancelled'
     FROM applications a
    WHERE iv.application_id=a.application_id
      AND a.interview_approved_at IS NULL
      AND iv.status='scheduled'`,
  `UPDATE applications
      SET status='pending', updated_at=NOW()
    WHERE interview_approved_at IS NULL AND status='interview_scheduled'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique ON users (LOWER(email))`,
  `CREATE INDEX IF NOT EXISTS password_reset_requests_expiry_idx ON password_reset_requests (otp_expires_at)`,
  // ── responses: per-answer AI analysis output ────────────────────────────────
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS transcript       TEXT`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS duration_secs    NUMERIC(8,2)`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS nlp_score        NUMERIC(5,2)`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS emotion_score    NUMERIC(5,2)`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS voice_score      NUMERIC(5,2)`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS question_score   NUMERIC(5,2)`,
  // Binary confidence classification (Confident / Not Confident) — see vision.py
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS confidence_label TEXT`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS emotion_timeline JSONB`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS prosody          JSONB`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS nlp_detail       JSONB`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS analysis_status  TEXT DEFAULT 'pending'`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS analysis_error   TEXT`,
  `ALTER TABLE responses ADD COLUMN IF NOT EXISTS analyzed_at      TIMESTAMPTZ`,

  // Collapse any pre-existing duplicate answers (keep the newest) so the unique
  // constraint below can be added, then make re-submission idempotent.
  `DELETE FROM responses WHERE response_id IN (
     SELECT response_id FROM (
       SELECT response_id,
              ROW_NUMBER() OVER (
                PARTITION BY interview_id, question_id ORDER BY submitted_at DESC
              ) AS rn
       FROM responses
     ) dupes WHERE dupes.rn > 1
   )`,
  `DO $$ BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'responses_interview_question_uniq' AND conrelid='responses'::regclass
     ) THEN
       ALTER TABLE responses
         ADD CONSTRAINT responses_interview_question_uniq UNIQUE (interview_id, question_id);
     END IF;
   END $$`,
  `CREATE INDEX IF NOT EXISTS responses_interview_idx ON responses (interview_id)`,

  // ── scores: aggregate metrics surfaced to candidate + HR ───────────────────
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS confidence_score   NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS confidence_label   TEXT`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS confident_pct      NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS not_confident_pct  NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS wpm                NUMERIC(6,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS clarity_score      NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS fluency_score      NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS grammar_score      NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS completeness_score NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS similarity_score   NUMERIC(5,2)`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS ai_summary         TEXT`,
  `ALTER TABLE scores ADD COLUMN IF NOT EXISTS explainability     JSONB`,
  `CREATE INDEX IF NOT EXISTS scores_job_final_idx ON scores (job_id, final_score DESC)`,
];

export const initDB = async () => {
  const client = await pool.connect();
  try {
    // Run each DDL statement individually — pg does not support multi-statement queries
    for (const sql of CREATE_STATEMENTS) {
      await client.query(sql);
    }

    // Fail startup if an idempotent migration fails; do not serve an unknown schema.
    for (const sql of MIGRATION_STATEMENTS) await client.query(sql);

    // Seed global AI config row (job_id IS NULL)
    await client.query(`
      INSERT INTO ai_config (nlp_weight, emotion_weight, voice_weight, shortlist_pct)
      SELECT 100, 0, 0, 30
      WHERE NOT EXISTS (SELECT 1 FROM ai_config WHERE job_id IS NULL)
    `);

    // Check if demo users exist
    const { rows: existingUsers } = await client.query(
      `SELECT email FROM users WHERE email IN ('candidate@demo.com','hr@demo.com','admin@demo.com')`
    );
    const existingEmails = existingUsers.map(r => r.email);

    if (process.env.SEED_DEMO_DATA === 'true' && existingEmails.length < 3) {
      const bcrypt = await import('bcryptjs');
      const hash = (p) => bcrypt.default.hashSync(p, 10);
      const pw = hash('demo1234');

      if (!existingEmails.includes('candidate@demo.com')) {
        await client.query(
          `INSERT INTO users (user_id, name, email, password_hash, role)
           VALUES ('00000000-0000-0000-0000-000000000001','Asad Asghar','candidate@demo.com',$1,'candidate')
           ON CONFLICT (email) DO NOTHING`,
          [pw]
        );
        await client.query(
          `INSERT INTO candidate_profiles (user_id)
           VALUES ('00000000-0000-0000-0000-000000000001')
           ON CONFLICT DO NOTHING`
        );
      }

      if (!existingEmails.includes('hr@demo.com')) {
        await client.query(
          `INSERT INTO users (user_id, name, email, password_hash, role)
           VALUES ('00000000-0000-0000-0000-000000000002','Mudassar Nawaz','hr@demo.com',$1,'hr_manager')
           ON CONFLICT (email) DO NOTHING`,
          [pw]
        );
      }

      if (!existingEmails.includes('admin@demo.com')) {
        await client.query(
          `INSERT INTO users (user_id, name, email, password_hash, role)
           VALUES ('00000000-0000-0000-0000-000000000003','Admin User','admin@demo.com',$1,'admin')
           ON CONFLICT (email) DO NOTHING`,
          [pw]
        );
      }
    }

    // Seed demo company
    await client.query(`
      INSERT INTO companies (company_id, name, email, industry, size, status)
      VALUES ('00000000-0000-0000-0000-000000000010','RecruitaX Corp','info@recruitax.com','Technology','51-200','approved')
      ON CONFLICT DO NOTHING
    `);

    // Older jobs predate the company link and therefore appeared as
    // “RecruitaX Corp” in job pages only through a display fallback. Persist the
    // same real company association so company-level administration can report
    // their active jobs and recruiters accurately.
    await client.query(`
      WITH default_company AS (
        SELECT company_id FROM companies
         WHERE name='RecruitaX Corp' AND status='approved'
         ORDER BY created_at ASC
         LIMIT 1
      )
      UPDATE jobs
         SET company_id=default_company.company_id
        FROM default_company
       WHERE jobs.company_id IS NULL
    `);

    // An AI-enabled job must always have active questions available. If an
    // administrator archived every existing question, restore the starter bank
    // once rather than allowing candidates to create unusable applications.
    const { rows: qCount } = await client.query('SELECT count(*) FROM questions WHERE is_active = TRUE');
    if (parseInt(qCount[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO questions (question_text, model_answer, category, difficulty, time_limit_secs) VALUES
        ('Tell me about yourself and your professional background.',
         'Structured self-introduction covering education, experience, and career goals.',
         'General', 'EASY', 120),
        ('Describe a challenging technical problem you solved recently.',
         'Specific scenario with clear problem, approach taken, and measurable outcome.',
         'Technical', 'MEDIUM', 180),
        ('How do you handle tight deadlines and high-pressure situations?',
         'A concrete example demonstrating time management and composure under pressure.',
         'Behavioral', 'MEDIUM', 150),
        ('Where do you see your career in the next 5 years?',
         'Growth-oriented and realistic plan showing ambition aligned with the company.',
         'Career', 'EASY', 120),
        ('Walk me through a key technical concept from your area of expertise.',
         'Clear, concise explanation at appropriate depth showing depth of knowledge.',
         'Technical', 'HARD', 180)
      `);
    }

    console.log('✅ Database initialised — all tables ready.');
  } catch (err) {
    console.error('❌ DB init error:', err.message);
    throw err;
  } finally {
    client.release();
  }
};
