// backend/routes/admin.js — Admin-only platform management endpoints
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { ensureLocalAIService } from '../utils/localAIService.js';

const router = Router();
const guard = [requireAuth, requireRole('admin')];

// GET /api/admin/dashboard
router.get('/dashboard', ...guard, async (req, res) => {
    try {
        const [usersRes, candidatesRes, hrRes, interviewsRes, completedRes, jobsRes, todayRes, trendRes] = await Promise.all([
            pool.query("SELECT COUNT(*) FROM users"),
            pool.query("SELECT COUNT(*) FROM users WHERE role='candidate' AND is_active=TRUE"),
            pool.query("SELECT COUNT(*) FROM users WHERE role='hr_manager' AND is_active=TRUE"),
            pool.query("SELECT COUNT(*) FROM interviews"),
            pool.query("SELECT COUNT(*) FROM interviews WHERE status='completed'"),
            pool.query("SELECT COUNT(*) FROM jobs WHERE status='active'"),
            pool.query("SELECT COUNT(*) FROM interviews WHERE created_at >= CURRENT_DATE AND created_at < CURRENT_DATE + INTERVAL '1 day'"),
            pool.query(
                `SELECT TO_CHAR(days.day, 'Mon DD') AS day, COUNT(u.user_id)::int AS users
                   FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') AS days(day)
              LEFT JOIN users u ON u.created_at >= days.day AND u.created_at < days.day + INTERVAL '1 day'
                  GROUP BY days.day ORDER BY days.day`,
            ),
        ]);

        return res.json({
            total_users: parseInt(usersRes.rows[0].count, 10),
            active_candidates: parseInt(candidatesRes.rows[0].count, 10),
            active_hr_managers: parseInt(hrRes.rows[0].count, 10),
            total_interviews: parseInt(interviewsRes.rows[0].count, 10),
            completed_interviews: parseInt(completedRes.rows[0].count, 10),
            total_jobs: parseInt(jobsRes.rows[0].count, 10),
            system_health: 'healthy',
            interviews_today: parseInt(todayRes.rows[0].count, 10),
            user_trend: trendRes.rows.map(row => ({ day: row.day, users: row.users })),
        });
    } catch (err) {
        console.error('[GET /api/admin/dashboard]', err.message);
        return res.status(500).json({ detail: 'Failed to load admin dashboard.' });
    }
});

// GET /api/admin/users
router.get('/users', ...guard, async (req, res) => {
    const { page = 1, size = 20, role, search, is_active } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(size);
    const conditions = [];
    const params = [];
    let idx = 1;

    if (role) { conditions.push(`role = $${idx}`); params.push(role); idx++; }
    if (search) {
        conditions.push(`(name ILIKE $${idx} OR email ILIKE $${idx})`);
        params.push(`%${search}%`); idx++;
    }
    if (is_active !== undefined) {
        conditions.push(`is_active = $${idx}`);
        params.push(is_active === 'true'); idx++;
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    try {
        const { rows } = await pool.query(
            `SELECT user_id, name, email, role, is_active, created_at
       FROM users ${where} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, parseInt(size), offset]
        );
        const { rows: cnt } = await pool.query(`SELECT COUNT(*) FROM users ${where}`, params);

        return res.json({
            items: rows,
            total: parseInt(cnt[0].count, 10),
            page: parseInt(page),
            size: parseInt(size),
        });
    } catch (err) {
        console.error('[GET /api/admin/users]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch users.' });
    }
});

// PUT /api/admin/users/:id
router.put('/users/:id', ...guard, async (req, res) => {
    const { name, is_active, role } = req.body;
    const { id } = req.params;

    try {
        const existing = await pool.query('SELECT * FROM users WHERE user_id=$1', [id]);
        if (existing.rows.length === 0) return res.status(404).json({ detail: 'User not found.' });

        const u = existing.rows[0];
        const { rows } = await pool.query(
            `UPDATE users SET
         name=$1, is_active=$2, role=$3
       WHERE user_id=$4 RETURNING user_id, name, email, role, is_active, created_at`,
            [name ?? u.name, is_active ?? u.is_active, role ?? u.role, id]
        );
        return res.json(rows[0]);
    } catch (err) {
        console.error('[PUT /api/admin/users/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to update user.' });
    }
});

// DELETE /api/admin/users/:id — soft deactivate
router.delete('/users/:id', ...guard, async (req, res) => {
    try {
        await pool.query("UPDATE users SET is_active=FALSE WHERE user_id=$1", [req.params.id]);
        return res.json({ message: 'User deactivated.' });
    } catch (err) {
        return res.status(500).json({ detail: 'Failed to deactivate user.' });
    }
});

// POST /api/admin/users/cleanup-generated-tests
// Deletes only accounts produced by historic local test scripts. This deliberately
// excludes admins and never matches ordinary user email addresses.
router.post('/users/cleanup-generated-tests', ...guard, async (_req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows: targets } = await client.query(
            `SELECT user_id FROM users
              WHERE role <> 'admin' AND (
                LOWER(email) IN ('testhr@gmail.com','testcandidate@gmail.com')
                OR LOWER(email) ~ '^(cand|hr)_[0-9]+@test\\.com$'
              )`
        );
        const userIds = targets.map(row => row.user_id);
        if (!userIds.length) {
            await client.query('COMMIT');
            return res.json({ removed_users: 0, removed_jobs: 0, message: 'No generated test accounts found.' });
        }
        const { rows: jobs } = await client.query('SELECT job_id FROM jobs WHERE hr_id=ANY($1::uuid[])', [userIds]);
        const jobIds = jobs.map(row => row.job_id);
        const interviewIds = (await client.query(
            `SELECT interview_id FROM interviews
              WHERE candidate_id=ANY($1::uuid[]) OR job_id=ANY($2::uuid[])`, [userIds, jobIds]
        )).rows.map(row => row.interview_id);
        await client.query('DELETE FROM responses WHERE candidate_id=ANY($1::uuid[]) OR interview_id=ANY($2::uuid[])', [userIds, interviewIds]);
        await client.query('DELETE FROM scores WHERE candidate_id=ANY($1::uuid[]) OR interview_id=ANY($2::uuid[]) OR job_id=ANY($3::uuid[])', [userIds, interviewIds, jobIds]);
        await client.query('DELETE FROM analysis_jobs WHERE interview_id=ANY($1::uuid[])', [interviewIds]);
        await client.query('DELETE FROM interviews WHERE interview_id=ANY($1::uuid[])', [interviewIds]);
        await client.query('DELETE FROM applications WHERE candidate_id=ANY($1::uuid[]) OR job_id=ANY($2::uuid[])', [userIds, jobIds]);
        await client.query('DELETE FROM job_questions WHERE job_id=ANY($1::uuid[])', [jobIds]);
        await client.query('DELETE FROM ai_config WHERE job_id=ANY($1::uuid[])', [jobIds]);
        await client.query('UPDATE applications SET interview_approved_by=NULL, reviewed_by=NULL WHERE interview_approved_by=ANY($1::uuid[]) OR reviewed_by=ANY($1::uuid[])', [userIds]);
        await client.query('DELETE FROM jobs WHERE job_id=ANY($1::uuid[])', [jobIds]);
        await client.query('DELETE FROM password_reset_requests WHERE email IN (SELECT email FROM users WHERE user_id=ANY($1::uuid[]))', [userIds]);
        await client.query('DELETE FROM registration_verifications WHERE email IN (SELECT email FROM users WHERE user_id=ANY($1::uuid[]))', [userIds]);
        await client.query('DELETE FROM users WHERE user_id=ANY($1::uuid[])', [userIds]);
        await client.query('COMMIT');
        return res.json({ removed_users: userIds.length, removed_jobs: jobIds.length, message: `Removed ${userIds.length} generated test account(s).` });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[POST /api/admin/users/cleanup-generated-tests]', err.message);
        return res.status(500).json({ detail: 'Could not remove generated test accounts.' });
    } finally {
        client.release();
    }
});

// GET /api/admin/companies
router.get('/companies', ...guard, async (req, res) => {
    const { page = 1, size = 20, search, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(size);
    const conditions = [];
    const params = [];
    let idx = 1;

    if (search) { conditions.push(`name ILIKE $${idx}`); params.push(`%${search}%`); idx++; }
    if (status) { conditions.push(`status = $${idx}`); params.push(status); idx++; }
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    try {
        const { rows } = await pool.query(
            `SELECT co.*, COUNT(j.job_id) AS jobs_count, COUNT(DISTINCT j.hr_id) AS hr_count
       FROM companies co
       LEFT JOIN jobs j ON j.company_id=co.company_id
       ${where}
       GROUP BY co.company_id ORDER BY co.created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, parseInt(size), offset]
        );
        const { rows: cnt } = await pool.query(`SELECT COUNT(*) FROM companies ${where}`, params);
        return res.json({
            items: rows.map(c => ({
                id: c.company_id, name: c.name, email: c.email,
                industry: c.industry, size: c.size, status: c.status,
                createdAt: c.created_at, jobsCount: parseInt(c.jobs_count), hrCount: parseInt(c.hr_count),
            })),
            total: parseInt(cnt[0].count, 10),
            page: parseInt(page), size: parseInt(size),
        });
    } catch (err) {
        return res.status(500).json({ detail: 'Failed to fetch companies.' });
    }
});

// PUT /api/admin/companies/:id/approve
router.put('/companies/:id/approve', ...guard, async (req, res) => {
    try {
        await pool.query("UPDATE companies SET status='approved' WHERE company_id=$1", [req.params.id]);
        return res.json({ message: 'Company approved.' });
    } catch (err) { return res.status(500).json({ detail: 'Server error.' }); }
});

// PUT /api/admin/companies/:id/reject
router.put('/companies/:id/reject', ...guard, async (req, res) => {
    try {
        await pool.query("UPDATE companies SET status='rejected' WHERE company_id=$1", [req.params.id]);
        return res.json({ message: 'Company rejected.' });
    } catch (err) { return res.status(500).json({ detail: 'Server error.' }); }
});

// GET /api/admin/system/logs — process-lifetime operational log buffer. Entries
// are emitted by the running backend only; no fabricated log rows are returned.
const LOG_BUFFER = [];
export const appendLog = (level, message) => {
    LOG_BUFFER.unshift({ timestamp: new Date().toISOString(), level, message });
    if (LOG_BUFFER.length > 500) LOG_BUFFER.pop();
};

router.get('/system/logs', ...guard, async (req, res) => {
    const { page = 1, level } = req.query;
    const filtered = level ? LOG_BUFFER.filter(l => l.level === level) : LOG_BUFFER;
    const size = 50;
    const offset = (parseInt(page) - 1) * size;
    return res.json({
        items: filtered.slice(offset, offset + size),
        total: filtered.length,
        page: parseInt(page),
        size,
    });
});

// GET /api/admin/ai-service/status — Python AI service health & loaded models
router.get('/ai-service/status', ...guard, async (req, res) => {
    const { modelsStatus } = await import('../utils/analysisClient.js');
    try {
        const status = await modelsStatus();
        if (!status.online) {
            const recovery = ensureLocalAIService();
            if (recovery.starting) {
                return res.json({ ...status, starting: true, error: 'AI service is starting and loading its models. Check again shortly.' });
            }
        }
        return res.json(status);
    } catch (err) {
        console.error('[GET /api/admin/ai-service/status]', err.message);
        return res.status(500).json({ detail: 'Failed to check AI service status.' });
    }
});

export default router;
