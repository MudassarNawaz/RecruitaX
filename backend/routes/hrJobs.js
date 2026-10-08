// backend/routes/hrJobs.js — HR-scoped job management (/api/hr/jobs)
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();
const MAX_PAGE_SIZE = 100;

const parsePagination = (pageValue, pageSizeValue) => {
    const page = Number.parseInt(String(pageValue ?? 1), 10);
    const pageSize = Number.parseInt(String(pageSizeValue ?? 20), 10);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
        return null;
    }
    return { page, pageSize, offset: (page - 1) * pageSize };
};

/**
 * How many questions an interview for this job will contain.
 *
 * This used to be `COUNT(DISTINCT iq.question_id)` over `interview_questions`,
 * which is 0 until a candidate applies — so HR's own job list reported "0
 * questions" for every job it had just posted. The questions are drawn at apply
 * time, so the honest figure is the batch size capped by the active bank.
 */
const QUESTIONS_COUNT_SQL = `
  (SELECT COUNT(*)::int
     FROM job_questions jq
     JOIN questions q ON q.question_id=jq.question_id
    WHERE jq.job_id=j.job_id AND q.is_active=TRUE) AS questions_count`;

// Map row → frontend shape
const mapJob = (r) => ({
    id: r.job_id,
    title: r.title,
    company: r.company_name || 'RecruitaX Corp',
    location: r.location,
    type: r.type,
    salaryMin: parseInt(r.salary_min, 10),
    salaryMax: parseInt(r.salary_max, 10),
    currency: 'PKR',
    skills: r.skills || [],
    description: r.description,
    requirements: r.requirements || [],
    aiEnabled: r.ai_enabled,
    status: r.status,
    deadline: r.deadline,
    createdAt: r.created_at,
    applicants: parseInt(r.applicants_count || 0, 10),   // ManageJobs.tsx uses j.applicants
    applicantsCount: parseInt(r.applicants_count || 0, 10),
    questionsCount: parseInt(r.questions_count || 0, 10),
    // How many of those applicants have actually been scored — the number that
    // decides whether the leaderboard button leads anywhere useful.
    scoredCount: parseInt(r.scored_count || 0, 10),
    nlpWeight: 100,
    emotionWeight: 0,
    voiceWeight: 0,
});

// ── GET /api/hr/jobs ─────────────────────────────────────────────────────────
// Returns jobs created by the logged-in HR manager, enriched with applicant counts.
router.get('/', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const { search, status, type } = req.query;
    const pagination = parsePagination(req.query.page, req.query.pageSize);
    if (!pagination) return res.status(400).json({ detail: `page must be positive and pageSize must be between 1 and ${MAX_PAGE_SIZE}.` });

    const conditions = [];
    const params = [];
    let idx = 1;
    if (req.user.role === 'hr_manager') {
        conditions.push(`j.hr_id = $${idx}`);
        params.push(req.user.userId);
        idx++;
    }

    if (search) {
        conditions.push(`(j.title ILIKE $${idx} OR j.location ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }
    if (status) {
        conditions.push(`j.status = $${idx}`);
        params.push(status);
        idx++;
    }
    if (type) {
        conditions.push(`j.type = $${idx}`);
        params.push(type);
        idx++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    try {
        const { rows } = await pool.query(
            `SELECT j.*,
              COALESCE(co.name, 'RecruitaX Corp') AS company_name,
              COUNT(DISTINCT a.application_id)    AS applicants_count,
              COUNT(DISTINCT s.score_id)          AS scored_count,
              ${QUESTIONS_COUNT_SQL}
       FROM jobs j
       LEFT JOIN companies co ON co.company_id = j.company_id
       LEFT JOIN applications a ON a.job_id = j.job_id
       LEFT JOIN scores s ON s.job_id = j.job_id
       ${where}
       GROUP BY j.job_id, co.name
       ORDER BY j.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, pagination.pageSize, pagination.offset]
        );

        const { rows: cntRows } = await pool.query(
            `SELECT COUNT(*) FROM jobs j ${where}`,
            params
        );

        return res.json({
            data: rows.map(mapJob),
            total: parseInt(cntRows[0].count, 10),
            page: pagination.page,
            pageSize: pagination.pageSize,
        });
    } catch (err) {
        console.error('[GET /api/hr/jobs]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch HR jobs.' });
    }
});

// ── GET /api/hr/jobs/stats ───────────────────────────────────────────────────
// Quick summary stats for the HR dashboard widget
router.get('/stats', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    try {
        const scopeWhere = req.user.role === 'admin' ? '' : 'WHERE hr_id = $1';
        const scopeParams = req.user.role === 'admin' ? [] : [req.user.userId];
        const { rows } = await pool.query(
            `SELECT
               COUNT(*) FILTER (WHERE status = 'active')  AS active_jobs,
               COUNT(*) FILTER (WHERE status = 'draft')   AS draft_jobs,
               COUNT(*) FILTER (WHERE status = 'closed')  AS closed_jobs,
               COUNT(*)                                    AS total_jobs
             FROM jobs
             ${scopeWhere}`,
            scopeParams
        );

        const { rows: appRows } = await pool.query(
            `SELECT COUNT(*) AS total_applicants
             FROM applications a
             JOIN jobs j ON j.job_id = a.job_id
             ${req.user.role === 'admin' ? '' : 'WHERE j.hr_id = $1'}`,
            scopeParams
        );

        return res.json({
            activeJobs: parseInt(rows[0].active_jobs, 10),
            draftJobs: parseInt(rows[0].draft_jobs, 10),
            closedJobs: parseInt(rows[0].closed_jobs, 10),
            totalJobs: parseInt(rows[0].total_jobs, 10),
            totalApplicants: parseInt(appRows[0].total_applicants, 10),
        });
    } catch (err) {
        console.error('[GET /api/hr/jobs/stats]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch stats.' });
    }
});

export default router;
