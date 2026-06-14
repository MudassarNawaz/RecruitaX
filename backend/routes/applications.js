// backend/routes/applications.js
import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// ── GET /api/applications/my — Candidate's own applications ────────────────
router.get('/my', authenticate, authorize('candidate'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { page = 1, pageSize = 10 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  try {
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM applications WHERE candidate_id = $1',
      [req.user.userId]
    );

    const result = await pool.query(
      `SELECT a.*, j.title as job_title, j.location, j.type,
              u.name as company_name
       FROM applications a
       JOIN jobs j ON j.job_id = a.job_id
       JOIN users u ON u.user_id = j.created_by
       WHERE a.candidate_id = $1
       ORDER BY a.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.userId, parseInt(pageSize), offset]
    );

    res.json({
      data: result.rows.map(r => ({
        id: r.application_id,
        jobId: r.job_id,
        jobTitle: r.job_title,
        company: r.company_name,
        location: r.location,
        type: r.type,
        status: r.status,
        isShortlisted: r.is_shortlisted,
        appliedAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      pageSize: parseInt(pageSize),
    });
  } catch (err) {
    console.error('My applications error:', err.message);
    res.status(500).json({ message: 'Failed to fetch applications.' });
  }
});

// ── GET /api/applications/:id — Single application detail ──────────────────
router.get('/:id', authenticate, async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const result = await pool.query(
      `SELECT a.*, j.title as job_title, j.location, j.type, j.description,
              u.name as company_name
       FROM applications a
       JOIN jobs j ON j.job_id = a.job_id
       JOIN users u ON u.user_id = j.created_by
       WHERE a.application_id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) return res.status(404).json({ message: 'Application not found.' });

    const r = result.rows[0];

    // Candidates can only see their own; HR can see any
    if (req.user.role === 'candidate' && r.candidate_id !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    res.json({
      id: r.application_id,
      jobId: r.job_id,
      jobTitle: r.job_title,
      company: r.company_name,
      location: r.location,
      type: r.type,
      status: r.status,
      isShortlisted: r.is_shortlisted,
      appliedAt: r.created_at,
      updatedAt: r.updated_at,
    });
  } catch (err) {
    console.error('Application detail error:', err.message);
    res.status(500).json({ message: 'Failed to fetch application.' });
  }
});

// ── PATCH /api/applications/:id/status — Update application status (HR) ────
router.patch('/:id/status', authenticate, authorize('hr_manager', 'admin'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { status } = req.body;

  const validStatuses = ['pending', 'under_review', 'shortlisted', 'rejected', 'interview_scheduled'];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ message: `Status must be one of: ${validStatuses.join(', ')}` });
  }

  try {
    const isShortlisted = status === 'shortlisted';
    const result = await pool.query(
      `UPDATE applications
       SET status = $1, is_shortlisted = $2, updated_at = NOW()
       WHERE application_id = $3
       RETURNING *`,
      [status, isShortlisted, req.params.id]
    );

    if (result.rows.length === 0) return res.status(404).json({ message: 'Application not found.' });

    res.json({
      id: result.rows[0].application_id,
      status: result.rows[0].status,
      isShortlisted: result.rows[0].is_shortlisted,
      updatedAt: result.rows[0].updated_at,
    });
  } catch (err) {
    console.error('Update status error:', err.message);
    res.status(500).json({ message: 'Failed to update application status.' });
  }
});

export default router;
