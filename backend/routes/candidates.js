// backend/routes/candidates.js
import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// ── GET /api/candidates/dashboard — Candidate dashboard stats ────────────────
router.get('/dashboard', authenticate, authorize('candidate'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const userId = req.user.userId;

    const [apps, shortlisted, completed] = await Promise.all([
      pool.query(
        'SELECT COUNT(*) FROM applications WHERE candidate_id = $1',
        [userId]
      ),
      pool.query(
        `SELECT COUNT(*) FROM applications WHERE candidate_id = $1 AND is_shortlisted = true`,
        [userId]
      ),
      pool.query(
        `SELECT COUNT(*) FROM applications WHERE candidate_id = $1 AND status = 'interview_scheduled'`,
        [userId]
      ),
    ]);

    res.json({
      applications_count: parseInt(apps.rows[0].count),
      shortlisted_count: parseInt(shortlisted.rows[0].count),
      completed_interviews: parseInt(completed.rows[0].count),
      pending_interviews: 0,
      next_interview: null,
    });
  } catch (err) {
    console.error('Candidate dashboard error:', err.message);
    res.status(500).json({ message: 'Failed to fetch dashboard stats.' });
  }
});

// ── GET /api/candidates/profile — Candidate's own profile ───────────────────
router.get('/profile', authenticate, authorize('candidate'), async (req, res) => {
  const pool = req.app.locals.pool;
  try {
    const result = await pool.query(
      `SELECT user_id, name, email, phone, bio,
              skills_profile, years_of_experience, linkedin_url, portfolio_url,
              created_at
       FROM users WHERE user_id = $1`,
      [req.user.userId]
    );

    if (result.rows.length === 0) return res.status(404).json({ message: 'Profile not found.' });

    const u = result.rows[0];
    res.json({
      userId: u.user_id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      bio: u.bio,
      skillsProfile: typeof u.skills_profile === 'string'
        ? JSON.parse(u.skills_profile)
        : (u.skills_profile || []),
      yearsOfExperience: u.years_of_experience || 0,
      linkedinUrl: u.linkedin_url,
      portfolioUrl: u.portfolio_url,
      createdAt: u.created_at,
    });
  } catch (err) {
    console.error('Get profile error:', err.message);
    res.status(500).json({ message: 'Failed to fetch profile.' });
  }
});

// ── PUT /api/candidates/profile — Update candidate profile ──────────────────
router.put('/profile', authenticate, authorize('candidate'), async (req, res) => {
  const pool = req.app.locals.pool;
  const { bio, skills_profile, years_of_experience, linkedin_url, portfolio_url, phone } = req.body;

  try {
    const result = await pool.query(
      `UPDATE users SET
         bio = COALESCE($1, bio),
         skills_profile = COALESCE($2, skills_profile),
         years_of_experience = COALESCE($3, years_of_experience),
         linkedin_url = COALESCE($4, linkedin_url),
         portfolio_url = COALESCE($5, portfolio_url),
         phone = COALESCE($6, phone),
         updated_at = NOW()
       WHERE user_id = $7
       RETURNING user_id, name, email, phone, bio, skills_profile,
                 years_of_experience, linkedin_url, portfolio_url`,
      [
        bio,
        skills_profile ? JSON.stringify(skills_profile) : null,
        years_of_experience,
        linkedin_url,
        portfolio_url,
        phone,
        req.user.userId,
      ]
    );

    const u = result.rows[0];
    res.json({
      userId: u.user_id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      bio: u.bio,
      skillsProfile: typeof u.skills_profile === 'string'
        ? JSON.parse(u.skills_profile)
        : (u.skills_profile || []),
      yearsOfExperience: u.years_of_experience || 0,
      linkedinUrl: u.linkedin_url,
      portfolioUrl: u.portfolio_url,
    });
  } catch (err) {
    console.error('Update profile error:', err.message);
    res.status(500).json({ message: 'Failed to update profile.' });
  }
});

export default router;
