// backend/routes/jobs.js
import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// ── GET /api/jobs — Browse all active jobs (candidates) / HR's own jobs ────
router.get('/', authenticate, async (req, res) => {
  const pool = req.app.locals.pool;
  const { page = 1, pageSize = 10, search, type, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);
  const limit = parseInt(pageSize);

  try {
    let whereConditions = [];
    let params = [];
    let paramCount = 1;

    // HR sees only their own jobs; candidates see all active jobs
    if (req.user.role === 'hr_manager') {
      whereConditions.push(`j.created_by = $${paramCount++}`);
      params.push(req.user.userId);
    } else {
      whereConditions.push(`j.status = 'active'`);
    }

    if (search) {
      whereConditions.push(`(j.title ILIKE $${paramCount} OR j.description ILIKE $${paramCount})`);
      params.push(`%${search}%`);
      paramCount++;
    }

    if (type) {
      whereConditions.push(`j.type = $${paramCount++}`);
      params.push(type);
    }

    if (status && req.user.role === 'hr_manager') {
      whereConditions.push(`j.status = $${paramCount++}`);
      params.push(status);
    }

    const where = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM jobs j ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
      `SELECT j.*, u.name as creator_name,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.job_id) as applicants_count
       FROM jobs j
       LEFT JOIN users u ON u.user_id = j.created_by
       ${where}
       ORDER BY j.created_at DESC
       LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      [...params, limit, offset]
    );

    const jobs = result.rows.map(mapJob);

    res.json({
      data: jobs,
      total,
      page: parseInt(page),
      pageSize: limit,
    });
  } catch (err) {
    console.error('List jobs error:', err.message);
    res.status(500).json({ message: 'Failed to fetch jobs.' });
  }
});

// ── GET /api/jobs/:id — Job detail ─────────────────────────────────────────
router.get('/:id', authenticate, async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const result = await pool.query(
      `SELECT j.*, u.name as creator_name,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.job_id) as applicants_count
       FROM jobs j
       LEFT JOIN users u ON u.user_id = j.created_by
       WHERE j.job_id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Job not found.' });
    }

    res.json(mapJob(result.rows[0]));
  } catch (err) {
    console.error('Job detail error:', err.message);
    res.status(500).json({ message: 'Failed to fetch job.' });
  }
});

// ── POST /api/jobs — Create job (HR only) ──────────────────────────────────
router.post('/', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const {
    title, description, requirements = [], location, type,
    salaryMin, salaryMax, skills = [], deadline,
    aiEnabled = true, nlpWeight = 40, emotionWeight = 30, voiceWeight = 30,
  } = req.body;

  if (!title || !description || !location || !type || !deadline) {
    return res.status(400).json({ message: 'Title, description, location, type and deadline are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO jobs
         (title, description, requirements, location, type, salary_min, salary_max,
          skills, deadline, ai_enabled, nlp_weight, emotion_weight, voice_weight,
          status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14)
       RETURNING *`,
      [
        title, description,
        JSON.stringify(requirements),
        location, type,
        salaryMin || 0, salaryMax || 0,
        JSON.stringify(skills),
        deadline, aiEnabled,
        nlpWeight, emotionWeight, voiceWeight,
        req.user.userId,
      ]
    );

    res.status(201).json(mapJob(result.rows[0]));
  } catch (err) {
    console.error('Create job error:', err.message);
    res.status(500).json({ message: 'Failed to create job.' });
  }
});

// ── PUT /api/jobs/:id — Update job (HR only, own job) ──────────────────────
router.put('/:id', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const {
    title, description, requirements, location, type,
    salaryMin, salaryMax, skills, deadline, aiEnabled, status,
    nlpWeight, emotionWeight, voiceWeight,
  } = req.body;

  try {
    // Ownership check
    const existing = await pool.query('SELECT created_by FROM jobs WHERE job_id = $1', [req.params.id]);
    if (existing.rows.length === 0) return res.status(404).json({ message: 'Job not found.' });
    if (req.user.role !== 'admin' && existing.rows[0].created_by !== req.user.userId) {
      return res.status(403).json({ message: 'You can only edit your own jobs.' });
    }

    const result = await pool.query(
      `UPDATE jobs SET
         title = COALESCE($1, title),
         description = COALESCE($2, description),
         requirements = COALESCE($3, requirements),
         location = COALESCE($4, location),
         type = COALESCE($5, type),
         salary_min = COALESCE($6, salary_min),
         salary_max = COALESCE($7, salary_max),
         skills = COALESCE($8, skills),
         deadline = COALESCE($9, deadline),
         ai_enabled = COALESCE($10, ai_enabled),
         status = COALESCE($11, status),
         nlp_weight = COALESCE($12, nlp_weight),
         emotion_weight = COALESCE($13, emotion_weight),
         voice_weight = COALESCE($14, voice_weight),
         updated_at = NOW()
       WHERE job_id = $15
       RETURNING *`,
      [
        title, description,
        requirements ? JSON.stringify(requirements) : null,
        location, type, salaryMin, salaryMax,
        skills ? JSON.stringify(skills) : null,
        deadline, aiEnabled, status,
        nlpWeight, emotionWeight, voiceWeight,
        req.params.id,
      ]
    );

    res.json(mapJob(result.rows[0]));
  } catch (err) {
    console.error('Update job error:', err.message);
    res.status(500).json({ message: 'Failed to update job.' });
  }
});

// ── DELETE /api/jobs/:id — Delete job (HR only, own job) ───────────────────
router.delete('/:id', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const existing = await pool.query('SELECT created_by FROM jobs WHERE job_id = $1', [req.params.id]);
    if (existing.rows.length === 0) return res.status(404).json({ message: 'Job not found.' });
    if (req.user.role !== 'admin' && existing.rows[0].created_by !== req.user.userId) {
      return res.status(403).json({ message: 'You can only delete your own jobs.' });
    }

    await pool.query('DELETE FROM jobs WHERE job_id = $1', [req.params.id]);
    res.json({ message: 'Job deleted successfully.' });
  } catch (err) {
    console.error('Delete job error:', err.message);
    res.status(500).json({ message: 'Failed to delete job.' });
  }
});

// ── POST /api/jobs/:id/apply — Apply to job (candidates only) ──────────────
router.post('/:id/apply', authenticate, authorize('candidate'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    // Check job exists and is active
    const job = await pool.query(
      `SELECT job_id, title, status FROM jobs WHERE job_id = $1`,
      [req.params.id]
    );
    if (job.rows.length === 0) return res.status(404).json({ message: 'Job not found.' });
    if (job.rows[0].status !== 'active') {
      return res.status(400).json({ message: 'This job is no longer accepting applications.' });
    }

    // Check duplicate application
    const duplicate = await pool.query(
      'SELECT application_id FROM applications WHERE job_id = $1 AND candidate_id = $2',
      [req.params.id, req.user.userId]
    );
    if (duplicate.rows.length > 0) {
      return res.status(409).json({ message: 'You have already applied for this job.' });
    }

    const result = await pool.query(
      `INSERT INTO applications (job_id, candidate_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING *`,
      [req.params.id, req.user.userId]
    );

    res.status(201).json({
      id: result.rows[0].application_id,
      jobId: result.rows[0].job_id,
      jobTitle: job.rows[0].title,
      status: result.rows[0].status,
      appliedAt: result.rows[0].created_at,
    });
  } catch (err) {
    console.error('Apply job error:', err.message);
    res.status(500).json({ message: 'Failed to apply. Please try again.' });
  }
});

// ── GET /api/jobs/:id/applicants — All applicants for a job (HR only) ───────
router.get('/:id/applicants', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { page = 1, pageSize = 20, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  try {
    let where = 'WHERE a.job_id = $1';
    const params = [req.params.id];

    if (status) {
      where += ` AND a.status = $2`;
      params.push(status);
    }

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM applications a ${where}`, params
    );

    const result = await pool.query(
      `SELECT a.*, u.name, u.email,
              u.phone, u.created_at as user_created_at
       FROM applications a
       JOIN users u ON u.user_id = a.candidate_id
       ${where}
       ORDER BY a.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, parseInt(pageSize), offset]
    );

    res.json({
      data: result.rows.map(r => ({
        applicationId: r.application_id,
        candidateId: r.candidate_id,
        name: r.name,
        email: r.email,
        status: r.status,
        appliedAt: r.created_at,
      })),
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      pageSize: parseInt(pageSize),
    });
  } catch (err) {
    console.error('Get applicants error:', err.message);
    res.status(500).json({ message: 'Failed to fetch applicants.' });
  }
});

// ── GET /api/jobs/:id/leaderboard — Ranked applicants (HR) ─────────────────
router.get('/:id/leaderboard', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const result = await pool.query(
      `SELECT a.application_id, a.candidate_id, a.status, a.is_shortlisted,
              a.created_at as applied_at,
              u.name, u.email
       FROM applications a
       JOIN users u ON u.user_id = a.candidate_id
       WHERE a.job_id = $1
       ORDER BY a.is_shortlisted DESC, a.created_at ASC`,
      [req.params.id]
    );

    res.json({
      data: result.rows.map((r, i) => ({
        rank: i + 1,
        applicationId: r.application_id,
        candidateId: r.candidate_id,
        name: r.name,
        email: r.email,
        status: r.status,
        isShortlisted: r.is_shortlisted,
        appliedAt: r.applied_at,
        // Scores will be added when interview module is built
        finalScore: null,
        nlpScore: null,
        emotionScore: null,
        voiceScore: null,
      })),
    });
  } catch (err) {
    console.error('Leaderboard error:', err.message);
    res.status(500).json({ message: 'Failed to fetch leaderboard.' });
  }
});

// ── Helper: map DB row → frontend Job shape ─────────────────────────────────
const mapJob = (row) => ({
  id: row.job_id,
  title: row.title,
  company: row.creator_name || 'RecruitaX',
  location: row.location,
  type: row.type,
  salaryMin: row.salary_min,
  salaryMax: row.salary_max,
  currency: 'PKR',
  skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : (row.skills || []),
  description: row.description,
  requirements: typeof row.requirements === 'string' ? JSON.parse(row.requirements) : (row.requirements || []),
  aiEnabled: row.ai_enabled,
  status: row.status,
  deadline: row.deadline,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  applicantsCount: parseInt(row.applicants_count || 0),
  questionsCount: 0,
  nlpWeight: row.nlp_weight,
  emotionWeight: row.emotion_weight,
  voiceWeight: row.voice_weight,
  createdBy: row.created_by,
});

export default router;
