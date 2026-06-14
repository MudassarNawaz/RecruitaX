// backend/routes/hr.js
import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// ── GET /api/hr/dashboard — HR dashboard stats ──────────────────────────────
router.get('/dashboard', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const userId = req.user.userId;

    const [activeJobs, totalApps, shortlisted] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) FROM jobs WHERE created_by = $1 AND status = 'active'`,
        [userId]
      ),
      pool.query(
        `SELECT COUNT(*) FROM applications a
         JOIN jobs j ON j.job_id = a.job_id
         WHERE j.created_by = $1`,
        [userId]
      ),
      pool.query(
        `SELECT COUNT(*) FROM applications a
         JOIN jobs j ON j.job_id = a.job_id
         WHERE j.created_by = $1 AND a.is_shortlisted = true`,
        [userId]
      ),
    ]);

    res.json({
      active_jobs: parseInt(activeJobs.rows[0].count),
      total_applications: parseInt(totalApps.rows[0].count),
      pending_interviews: 0, // Will update when interview module is built
      shortlisted_candidates: parseInt(shortlisted.rows[0].count),
      interviews_today: 0,
    });
  } catch (err) {
    console.error('HR dashboard error:', err.message);
    res.status(500).json({ message: 'Failed to fetch dashboard stats.' });
  }
});

// ── GET /api/hr/shortlisted — All shortlisted candidates (HR) ──────────────
router.get('/shortlisted', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { page = 1, pageSize = 20, job_id } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  try {
    let where = `WHERE a.is_shortlisted = true AND j.created_by = $1`;
    const params = [req.user.userId];

    if (job_id) {
      where += ` AND a.job_id = $2`;
      params.push(job_id);
    }

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM applications a JOIN jobs j ON j.job_id = a.job_id ${where}`,
      params
    );

    const result = await pool.query(
      `SELECT a.application_id, a.status, a.created_at as applied_at,
              u.user_id as candidate_id, u.name, u.email,
              j.title as job_title, j.job_id
       FROM applications a
       JOIN users u ON u.user_id = a.candidate_id
       JOIN jobs j ON j.job_id = a.job_id
       ${where}
       ORDER BY a.updated_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, parseInt(pageSize), offset]
    );

    res.json({
      items: result.rows.map(r => ({
        candidate_id: r.candidate_id,
        name: r.name,
        email: r.email,
        job_title: r.job_title,
        job_id: r.job_id,
        application_id: r.application_id,
        application_status: r.status,
        interview_status: null,
        final_score: null,
        is_shortlisted: true,
        applied_at: r.applied_at,
      })),
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      size: parseInt(pageSize),
    });
  } catch (err) {
    console.error('Shortlisted error:', err.message);
    res.status(500).json({ message: 'Failed to fetch shortlisted candidates.' });
  }
});

// ── GET /api/hr/candidates/:id — Candidate review detail ────────────────────
router.get('/candidates/:id', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const userResult = await pool.query(
      `SELECT u.user_id, u.name, u.email, u.phone,
              a.application_id, a.job_id, a.status, a.is_shortlisted,
              j.title as job_title
       FROM users u
       JOIN applications a ON a.candidate_id = u.user_id
       JOIN jobs j ON j.job_id = a.job_id
       WHERE u.user_id = $1 AND j.created_by = $2
       ORDER BY a.created_at DESC
       LIMIT 1`,
      [req.params.id, req.user.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: 'Candidate not found or not associated with your jobs.' });
    }

    const r = userResult.rows[0];

    res.json({
      candidate_id: r.user_id,
      name: r.name,
      email: r.email,
      resume_url: null,
      skills_profile: [],
      years_of_experience: 0,
      job_title: r.job_title,
      application_id: r.application_id,
      interview_id: null,
      interview_status: null,
      score: null, // Will be populated when interview module is built
    });
  } catch (err) {
    console.error('Candidate review error:', err.message);
    res.status(500).json({ message: 'Failed to fetch candidate detail.' });
  }
});

// ── PATCH /api/hr/candidates/:id/shortlist — Shortlist toggle ───────────────
router.patch('/candidates/:id/shortlist', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { is_shortlisted } = req.body;

  try {
    // Update all applications for this candidate on HR's jobs
    await pool.query(
      `UPDATE applications a
       SET is_shortlisted = $1,
           status = CASE WHEN $1 = true THEN 'shortlisted' ELSE 'under_review' END,
           updated_at = NOW()
       FROM jobs j
       WHERE a.job_id = j.job_id
         AND a.candidate_id = $2
         AND j.created_by = $3`,
      [is_shortlisted, req.params.id, req.user.userId]
    );

    res.json({ message: is_shortlisted ? 'Candidate shortlisted.' : 'Candidate removed from shortlist.' });
  } catch (err) {
    console.error('Shortlist toggle error:', err.message);
    res.status(500).json({ message: 'Failed to update shortlist status.' });
  }
});

// ── GET /api/hr/analytics — HR analytics data ───────────────────────────────
router.get('/analytics', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const userId = req.user.userId;

    // Applications over last 30 days
    const appsOverTime = await pool.query(
      `SELECT DATE(a.created_at) as date, COUNT(*) as count
       FROM applications a
       JOIN jobs j ON j.job_id = a.job_id
       WHERE j.created_by = $1
         AND a.created_at >= NOW() - INTERVAL '30 days'
       GROUP BY DATE(a.created_at)
       ORDER BY date ASC`,
      [userId]
    );

    // Top jobs by application count
    const topJobs = await pool.query(
      `SELECT j.title as job_title, COUNT(a.application_id) as application_count
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.job_id
       WHERE j.created_by = $1
       GROUP BY j.job_id, j.title
       ORDER BY application_count DESC
       LIMIT 5`,
      [userId]
    );

    res.json({
      applications_over_time: appsOverTime.rows.map(r => ({
        date: r.date,
        count: parseInt(r.count),
      })),
      score_distribution: [],
      emotion_breakdown: [],
      top_jobs: topJobs.rows.map(r => ({
        job_title: r.job_title,
        application_count: parseInt(r.application_count),
      })),
      avg_scores: { nlp: 0, emotion: 0, voice: 0 },
    });
  } catch (err) {
    console.error('Analytics error:', err.message);
    res.status(500).json({ message: 'Failed to fetch analytics.' });
  }
});

export default router;
