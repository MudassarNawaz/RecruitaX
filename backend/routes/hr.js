// backend/routes/hr.js — HR-specific endpoints
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { autoShortlist, getShortlistPct, recalcRanks } from '../utils/ranking.js';
import { QUESTIONS_PER_INTERVIEW } from '../utils/constants.js';
import { recordDecision } from '../utils/applicationDecisions.js';

const router = Router();
const guard = [requireAuth, requireRole('hr_manager', 'admin')];

const num = (value) => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
};
const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);

// GET /api/hr/applications — the pre-interview review queue. It intentionally
// starts from applications, not scores, so HR can review a CV before deciding
// whether the candidate receives an interview invitation.
router.get('/applications', ...guard, async (req, res) => {
    const { page = 1, size = 20, job_id, status } = req.query;
    const limit = Math.min(100, Math.max(1, Number.parseInt(size, 10) || 20));
    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const offset = (currentPage - 1) * limit;
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    const params = [hrId, job_id || null, status || null, limit, offset];

    try {
        const { rows } = await pool.query(
            `SELECT u.user_id AS candidate_id, u.name, u.email,
                    a.status AS application_status, a.applied_at,
                    j.job_id, j.title AS job_title,
                    iv.interview_id, iv.status AS interview_status,
                    s.final_score, s.nlp_score, s.emotion_score, s.voice_score,
                    s.confidence_label, s.rank, COALESCE(s.is_shortlisted,FALSE) AS is_shortlisted,
                    COUNT(*) OVER()::int AS total_count
               FROM applications a
               JOIN users u ON u.user_id=a.candidate_id
               JOIN jobs j ON j.job_id=a.job_id
          LEFT JOIN interviews iv ON iv.application_id=a.application_id
             AND a.interview_approved_at IS NOT NULL
             AND iv.status <> 'cancelled'
          LEFT JOIN scores s ON s.interview_id=iv.interview_id
              WHERE (j.hr_id=$1 OR $1::uuid IS NULL)
                AND ($2::uuid IS NULL OR j.job_id=$2)
                AND ($3::text IS NULL OR a.status=$3)
              ORDER BY a.applied_at DESC
              LIMIT $4 OFFSET $5`,
            params,
        );
        return res.json({
            items: rows.map((r) => ({
                candidate_id: r.candidate_id, name: r.name, email: r.email,
                job_id: r.job_id, job_title: r.job_title,
                application_status: r.application_status, applied_at: r.applied_at,
                interview_id: r.interview_id ?? null, interview_status: r.interview_status ?? null,
                final_score: round1(num(r.final_score)), nlp_score: round1(num(r.nlp_score)),
                emotion_score: round1(num(r.emotion_score)), voice_score: round1(num(r.voice_score)),
                confidence_label: r.confidence_label ?? null, rank: r.rank ?? null,
                is_shortlisted: Boolean(r.is_shortlisted),
            })),
            total: rows[0]?.total_count ?? 0, page: currentPage, size: limit,
        });
    } catch (err) {
        console.error('[GET /api/hr/applications]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch applications.' });
    }
});

// GET /api/hr/dashboard
router.get('/dashboard', ...guard, async (req, res) => {
    // An admin sees the whole platform; an HR manager only their own jobs. Passing
    // NULL and testing `$1::uuid IS NULL` keeps one SQL string for both cases.
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    const scope = '(j.hr_id = $1 OR $1::uuid IS NULL)';

    try {
        const [activeJobsRes, totalAppsRes, pendingIvRes, shortlistedRes, todayIvRes, avgRes] = await Promise.all([
            pool.query(`SELECT COUNT(*) FROM jobs j WHERE j.status='active' AND ${scope}`, [hrId]),
            pool.query(`SELECT COUNT(*) FROM applications a JOIN jobs j ON j.job_id=a.job_id WHERE ${scope}`, [hrId]),
            pool.query(`SELECT COUNT(*) FROM interviews iv JOIN jobs j ON j.job_id=iv.job_id WHERE iv.status='scheduled' AND ${scope}`, [hrId]),
            pool.query(`SELECT COUNT(*) FROM scores s JOIN jobs j ON j.job_id=s.job_id WHERE s.is_shortlisted=TRUE AND ${scope}`, [hrId]),
            pool.query(`SELECT COUNT(*) FROM interviews iv JOIN jobs j ON j.job_id=iv.job_id WHERE DATE(iv.completed_at)=CURRENT_DATE AND ${scope}`, [hrId]),
            // Real average, not the placeholder 75 this used to report.
            pool.query(`SELECT AVG(s.final_score) AS avg_score, COUNT(*)::int AS scored
                          FROM scores s JOIN jobs j ON j.job_id=s.job_id WHERE ${scope}`, [hrId]),
        ]);

        const recentJobsRes = await pool.query(
            `SELECT j.job_id AS id, j.title, j.status, j.ai_enabled, j.deadline,
                    COUNT(DISTINCT a.application_id) AS applicants
               FROM jobs j
          LEFT JOIN applications a ON a.job_id=j.job_id
              WHERE ${scope}
              GROUP BY j.job_id
              ORDER BY j.created_at DESC LIMIT 5`,
            [hrId]
        );

        const topCandidatesRes = await pool.query(
            `SELECT s.candidate_id AS id, u.name, s.final_score AS score,
                    j.title AS job_title, s.confidence_label, s.rank
               FROM scores s
               JOIN users u ON u.user_id=s.candidate_id
               JOIN jobs j ON j.job_id=s.job_id
              WHERE ${scope}
              ORDER BY s.final_score DESC LIMIT 4`,
            [hrId]
        );

        // Real activity feed: the most recent applications, completed interviews and
        // scores across this recruiter's jobs, merged newest-first.
        const activityRes = await pool.query(
            `(SELECT 'application' AS kind, a.applied_at AS at, u.name AS who, j.title AS what, NULL::numeric AS score
                FROM applications a
                JOIN jobs j ON j.job_id=a.job_id
                JOIN users u ON u.user_id=a.candidate_id
               WHERE ${scope} ORDER BY a.applied_at DESC LIMIT 8)
             UNION ALL
             (SELECT 'interview' AS kind, iv.completed_at AS at, u.name, j.title, NULL::numeric
                FROM interviews iv
                JOIN jobs j ON j.job_id=iv.job_id
                JOIN users u ON u.user_id=iv.candidate_id
               WHERE ${scope} AND iv.completed_at IS NOT NULL
               ORDER BY iv.completed_at DESC LIMIT 8)
             UNION ALL
             (SELECT 'score' AS kind, s.generated_at AS at, u.name, j.title, s.final_score
                FROM scores s
                JOIN jobs j ON j.job_id=s.job_id
                JOIN users u ON u.user_id=s.candidate_id
               WHERE ${scope} ORDER BY s.generated_at DESC LIMIT 8)
             ORDER BY at DESC NULLS LAST LIMIT 10`,
            [hrId]
        );

        const avg = avgRes.rows[0];
        const scoredCount = avg?.scored ?? 0;

        return res.json({
            stats: {
                totalJobs: parseInt(activeJobsRes.rows[0].count, 10),
                totalApplicants: parseInt(totalAppsRes.rows[0].count, 10),
                interviewsToday: parseInt(todayIvRes.rows[0].count, 10),
                // null, not 0 or 75, when nothing has been scored — the UI shows a dash.
                avgScore: scoredCount > 0 ? round1(num(avg.avg_score)) : null,
                scoredCount,
            },
            active_jobs: parseInt(activeJobsRes.rows[0].count, 10),
            total_applications: parseInt(totalAppsRes.rows[0].count, 10),
            pending_interviews: parseInt(pendingIvRes.rows[0].count, 10),
            shortlisted_candidates: parseInt(shortlistedRes.rows[0].count, 10),
            interviews_today: parseInt(todayIvRes.rows[0].count, 10),
            recentJobs: recentJobsRes.rows,
            topCandidates: topCandidatesRes.rows.map(r => ({
                ...r,
                score: round1(num(r.score)),
            })),
            recentActivity: activityRes.rows.map(r => ({
                kind: r.kind,
                at: r.at,
                who: r.who,
                what: r.what,
                score: round1(num(r.score)),
            })),
        });
    } catch (err) {
        console.error('[GET /api/hr/dashboard]', err.message);
        return res.status(500).json({ detail: 'Failed to load HR dashboard.' });
    }
});

// GET /api/hr/shortlisted
//
// `scope=all` lists every scored candidate (the "All Candidates" review page);
// the default lists only those flagged into the shortlist. Both are built off
// the `scores` table, so a candidate appears once the AI has produced a result —
// which is exactly when there is something for HR to review.
router.get('/shortlisted', ...guard, async (req, res) => {
    const { job_id, scope = 'shortlisted', page = 1, size = 20 } = req.query;
    const limit = Math.min(100, Math.max(1, parseInt(size, 10) || 20));
    const offset = (Math.max(1, parseInt(page, 10) || 1) - 1) * limit;
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    const shortlistedOnly = scope !== 'all';

    try {
        const { rows } = await pool.query(
            `SELECT u.user_id AS candidate_id, u.name, u.email,
                    j.title AS job_title, j.job_id,
                    a.status AS application_status, a.applied_at,
                    iv.status AS interview_status, iv.interview_id,
                    s.final_score, s.nlp_score, s.emotion_score, s.voice_score,
                    s.confidence_label, s.rank, s.is_shortlisted,
                    COUNT(*) OVER() ::int AS total_count
               FROM scores s
               JOIN users u ON u.user_id = s.candidate_id
               JOIN jobs j ON j.job_id = s.job_id
          LEFT JOIN interviews iv ON iv.interview_id = s.interview_id
          LEFT JOIN applications a ON a.application_id = iv.application_id
              WHERE ($5::boolean IS FALSE OR s.is_shortlisted = TRUE)
                AND (j.hr_id = $1 OR $1::uuid IS NULL)
                AND ($2::uuid IS NULL OR s.job_id = $2)
              ORDER BY s.final_score DESC
              LIMIT $3 OFFSET $4`,
            [hrId, job_id || null, limit, offset, shortlistedOnly]
        );

        return res.json({
            items: rows.map(r => ({
                candidate_id: r.candidate_id,
                name: r.name,
                email: r.email,
                job_id: r.job_id,
                job_title: r.job_title,
                application_status: r.application_status,
                interview_status: r.interview_status,
                interview_id: r.interview_id,
                final_score: round1(num(r.final_score)),
                nlp_score: round1(num(r.nlp_score)),
                emotion_score: round1(num(r.emotion_score)),
                voice_score: round1(num(r.voice_score)),
                confidence_label: r.confidence_label,
                rank: r.rank,
                is_shortlisted: r.is_shortlisted,
                applied_at: r.applied_at,
            })),
            total: rows[0]?.total_count ?? 0,
            page: Math.max(1, parseInt(page, 10) || 1),
            size: limit,
        });
    } catch (err) {
        console.error('[GET /api/hr/shortlisted]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch shortlisted candidates.' });
    }
});

// GET /api/hr/candidates/:candidateId
router.get('/candidates/:candidateId', ...guard, async (req, res) => {
    const { candidateId } = req.params;
    const { job_id } = req.query;
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;

    try {
        // Scoped by hr_id: a recruiter can only open candidates who applied to their
        // own jobs. The previous version joined every application for the user.
        const { rows } = await pool.query(
            `SELECT u.user_id AS candidate_id, u.name, u.email, u.phone, u.created_at AS joined_at,
                    cp.resume_url, cp.profile_photo_url, cp.skills_profile, cp.years_of_experience,
                    a.application_id, a.status AS application_status, a.applied_at,
                    a.reviewed_at, a.decision_reason,
                    iv.interview_id, iv.status AS interview_status, iv.completed_at,
                    j.job_id, j.title AS job_title, j.ai_enabled,
                    j.nlp_weight, j.emotion_weight, j.voice_weight,
                    COALESCE(co.name, 'RecruitaX Corp') AS company,
                    aj.status AS analysis_status, aj.error AS analysis_error,
                    s.aggregate_score, s.nlp_score, s.emotion_score, s.voice_score,
                    s.final_score, s.rank, s.is_shortlisted,
                    s.confidence_score, s.confidence_label, s.confident_pct, s.not_confident_pct,
                    s.wpm, s.clarity_score, s.fluency_score, s.grammar_score,
                    s.completeness_score, s.similarity_score, s.ai_summary, s.explainability
               FROM users u
          LEFT JOIN candidate_profiles cp ON cp.user_id = u.user_id
               JOIN applications a ON a.candidate_id = u.user_id
               JOIN jobs j ON j.job_id = a.job_id
          LEFT JOIN companies co ON co.company_id = j.company_id
          LEFT JOIN interviews iv ON iv.application_id = a.application_id
             AND a.interview_approved_at IS NOT NULL
             AND iv.status <> 'cancelled'
          LEFT JOIN analysis_jobs aj ON aj.interview_id = iv.interview_id
          LEFT JOIN scores s ON s.interview_id = iv.interview_id
              WHERE u.user_id = $1
                AND (j.hr_id = $2 OR $2::uuid IS NULL)
                AND ($3::uuid IS NULL OR j.job_id = $3)
              ORDER BY s.final_score DESC NULLS LAST, a.applied_at DESC
              LIMIT 1`,
            [candidateId, hrId, job_id || null]
        );
        if (rows.length === 0) {
            return res.status(404).json({ detail: 'Candidate not found for any of your jobs.' });
        }

        const r = rows[0];
        return res.json({
            candidate_id: r.candidate_id,
            name: r.name,
            email: r.email,
            phone: r.phone || null,
            joined_at: r.joined_at,
            resume_url: r.resume_url,
            profile_photo_url: r.profile_photo_url || null,
            skills_profile: r.skills_profile || [],
            years_of_experience: r.years_of_experience || 0,
            job_id: r.job_id,
            job_title: r.job_title || 'N/A',
            company: r.company,
            application_id: r.application_id,
            ai_enabled: r.ai_enabled,
            application_status: r.application_status,
            reviewed_at: r.reviewed_at,
            decision_reason: r.decision_reason,
            applied_at: r.applied_at,
            interview_id: r.interview_id,
            interview_status: r.interview_status,
            completed_at: r.completed_at,
            analysis_status: r.analysis_status || (r.final_score != null ? 'completed' : 'pending'),
            analysis_error: r.analysis_error,
            weights: r.explainability?.weights ?? {
                nlp: num(r.nlp_weight) ?? 50,
                emotion: num(r.emotion_weight) ?? 25,
                voice: num(r.voice_weight) ?? 25,
            },
            score: r.final_score != null ? {
                aggregate_score: round1(num(r.aggregate_score)),
                nlp_score: round1(num(r.nlp_score)),
                emotion_score: round1(num(r.emotion_score)),
                voice_score: round1(num(r.voice_score)),
                final_score: round1(num(r.final_score)),
                rank: r.rank,
                is_shortlisted: r.is_shortlisted,
                confidence_score: round1(num(r.confidence_score)),
                confidence_label: r.confidence_label,
                confident_pct: round1(num(r.confident_pct)),
                not_confident_pct: round1(num(r.not_confident_pct)),
                wpm: round1(num(r.wpm)),
                clarity_score: round1(num(r.clarity_score)),
                fluency_score: round1(num(r.fluency_score)),
                grammar_score: round1(num(r.grammar_score)),
                completeness_score: round1(num(r.completeness_score)),
                similarity_score: round1(num(r.similarity_score)),
                ai_summary: r.ai_summary,
                explainability: r.explainability,
            } : null,
        });
    } catch (err) {
        console.error('[GET /api/hr/candidates/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch candidate detail.' });
    }
});

// POST /api/hr/candidates/:candidateId/invite-interview
// This is the only path that schedules an interview. It verifies recruiter
// ownership, snapshots active questions, records the approver, and notifies the
// candidate in one transaction.
router.post('/candidates/:candidateId/invite-interview', ...guard, async (req, res) => {
    const { candidateId } = req.params;
    const { job_id } = req.body || {};
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    let client;

    try {
        client = await pool.connect();
        await client.query('BEGIN');
        const { rows: applications } = await client.query(
            `SELECT a.application_id, a.status, a.interview_approved_at,
                    j.job_id, j.title, j.ai_enabled
               FROM applications a
               JOIN jobs j ON j.job_id=a.job_id
              WHERE a.candidate_id=$1
                AND (j.hr_id=$2 OR $2::uuid IS NULL)
                AND ($3::uuid IS NULL OR j.job_id=$3)
              ORDER BY a.applied_at DESC
              LIMIT 1 FOR UPDATE`,
            [candidateId, hrId, job_id || null],
        );
        const application = applications[0];
        if (!application) {
            const error = new Error('No application found for this candidate on your jobs.');
            error.status = 404;
            throw error;
        }
        if (['rejected', 'selected'].includes(application.status)) {
            const error = new Error('An application with a final HR decision cannot be invited to interview.');
            error.status = 409;
            throw error;
        }
        if (!application.ai_enabled) {
            const error = new Error('This job does not use an AI interview.');
            error.status = 409;
            throw error;
        }

        const { rows: existingRows } = await client.query(
            `SELECT interview_id, status FROM interviews
              WHERE application_id=$1 AND status <> 'cancelled'
              ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
            [application.application_id],
        );
        if (existingRows[0]) {
            await client.query('COMMIT');
            return res.json({
                message: 'This candidate has already been invited to interview.',
                interview_id: existingRows[0].interview_id,
                already_invited: true,
            });
        }

        const { rows: questions } = await client.query(
            `SELECT jq.question_id
               FROM job_questions jq
               JOIN questions q ON q.question_id=jq.question_id
              WHERE jq.job_id=$1 AND q.is_active=TRUE
              ORDER BY jq.position ASC`,
            [application.job_id],
        );
        if (questions.length < QUESTIONS_PER_INTERVIEW) {
            const error = new Error(`This job needs at least ${QUESTIONS_PER_INTERVIEW} active job-specific questions before a candidate can be invited.`);
            error.status = 503;
            throw error;
        }

        const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const { rows: interviews } = await client.query(
            `INSERT INTO interviews (application_id, job_id, candidate_id, status, scheduled_at)
             VALUES ($1,$2,$3,'scheduled',$4) RETURNING interview_id`,
            [application.application_id, application.job_id, candidateId, scheduledAt],
        );
        const interviewId = interviews[0].interview_id;
        for (let position = 0; position < questions.length; position += 1) {
            await client.query(
                'INSERT INTO interview_questions (interview_id, question_id, position) VALUES ($1,$2,$3)',
                [interviewId, questions[position].question_id, position],
            );
        }
        await client.query(
            `UPDATE applications
                SET status='interview_scheduled', interview_approved_at=NOW(),
                    interview_approved_by=$1, updated_at=NOW()
              WHERE application_id=$2`,
            [req.user.userId, application.application_id],
        );
        await client.query(
            `INSERT INTO notifications (user_id, type, message, action_url)
             VALUES ($1,'interview_invite',$2,$3)`,
            [candidateId, `You have been shortlisted for an interview for ${application.title}.`, `/candidate/interview/live/${interviewId}`],
        );
        await client.query('COMMIT');
        return res.status(201).json({
            message: `Interview invitation sent for ${application.title}.`,
            interview_id: interviewId,
            already_invited: false,
        });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('[POST /api/hr/candidates/:candidateId/invite-interview]', err.message);
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Failed to invite candidate to interview.' });
    } finally {
        client?.release();
    }
});

// PATCH /api/hr/candidates/:candidateId/shortlist
router.patch('/candidates/:candidateId/shortlist', ...guard, async (req, res) => {
    const { is_shortlisted, job_id } = req.body;
    const { candidateId } = req.params;

    if (typeof is_shortlisted !== 'boolean') {
        return res.status(400).json({ detail: 'is_shortlisted (boolean) is required.' });
    }

    try {
        return res.json(await recordDecision({ candidateId, jobId: job_id, user: req.user,
            status: is_shortlisted ? 'shortlisted' : 'under_review' }));
    } catch (err) {
        console.error('[PATCH /api/hr/candidates/:id/shortlist]', err.message);
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Failed to update shortlist.' });
    }
});

// PATCH /api/hr/candidates/:candidateId/reject — the Reject button used to be
// local UI state only, so a rejection was lost on refresh.
router.patch('/candidates/:candidateId/reject', ...guard, async (req, res) => {
    const { candidateId } = req.params;
    const { job_id, reason } = req.body || {};

    try {
        return res.json(await recordDecision({ candidateId, jobId: job_id, user: req.user, status: 'rejected', reason }));
    } catch (err) {
        console.error('[PATCH /api/hr/candidates/:id/reject]', err.message);
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Failed to reject candidate.' });
    }
});

router.patch('/candidates/:candidateId/decision', ...guard, async (req, res) => {
    const { status, job_id, reason } = req.body || {};
    if (!['selected', 'rejected'].includes(status)) return res.status(400).json({ detail: 'Choose selected or rejected.' });
    try {
        return res.json(await recordDecision({ candidateId: req.params.candidateId, jobId: job_id, user: req.user, status, reason }));
    } catch (err) {
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Could not save the HR decision.' });
    }
});

// Legacy endpoint name: return top-percentage suggestions without making decisions.
router.post('/jobs/:jobId/auto-shortlist', ...guard, async (req, res) => {
    const { jobId } = req.params;
    const { pct } = req.body || {};
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;

    try {
        const { rows } = await pool.query(
            'SELECT job_id, title FROM jobs WHERE job_id=$1 AND (hr_id=$2 OR $2::uuid IS NULL)',
            [jobId, hrId]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });

        const parsed = Number.parseFloat(pct);
        const result = await autoShortlist(jobId, {
            pct: Number.isFinite(parsed) ? parsed : undefined,
        });

        return res.json({
            message: result.total === 0
                ? 'No scored candidates to recommend yet.'
                : `${result.recommended} candidates recommended for review. HR must record each decision.`,
            ...result,
        });
    } catch (err) {
        console.error('[POST /api/hr/jobs/:jobId/auto-shortlist]', err.message);
        return res.status(500).json({ detail: 'Failed to load candidate suggestions.' });
    }
});

// GET /api/hr/jobs/:jobId/shortlist-config
router.get('/jobs/:jobId/shortlist-config', ...guard, async (req, res) => {
    try {
        const pct = await getShortlistPct(req.params.jobId);
        const { rows } = await pool.query(
            `SELECT COUNT(*)::int AS scored,
                    COUNT(*) FILTER (WHERE is_shortlisted)::int AS shortlisted
               FROM scores WHERE job_id = $1`,
            [req.params.jobId]
        );
        return res.json({ pct, ...rows[0] });
    } catch (err) {
        console.error('[GET /api/hr/jobs/:jobId/shortlist-config]', err.message);
        return res.status(500).json({ detail: 'Failed to load shortlist settings.' });
    }
});

// PUT /api/hr/jobs/:jobId/shortlist-config — change the top-N% cutoff for a job.
router.put('/jobs/:jobId/shortlist-config', ...guard, async (req, res) => {
    const { jobId } = req.params;
    const pct = Number.parseFloat(req.body?.pct);
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;

    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
        return res.status(400).json({ detail: 'pct must be a number between 1 and 100.' });
    }

    try {
        const { rows } = await pool.query(
            'SELECT job_id FROM jobs WHERE job_id=$1 AND (hr_id=$2 OR $2::uuid IS NULL)',
            [jobId, hrId]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });

        // ai_config has one row per job (job_id UNIQUE), so upsert on it.
        await pool.query(
            `INSERT INTO ai_config (job_id, shortlist_pct)
             VALUES ($1, $2)
             ON CONFLICT (job_id) DO UPDATE SET shortlist_pct = EXCLUDED.shortlist_pct`,
            [jobId, pct]
        );
        await recalcRanks(jobId);
        return res.json({ message: `Shortlist cutoff set to the top ${pct}%.`, pct });
    } catch (err) {
        console.error('[PUT /api/hr/jobs/:jobId/shortlist-config]', err.message);
        return res.status(500).json({ detail: 'Failed to save shortlist settings.' });
    }
});

// GET /api/hr/analytics
router.get('/analytics', ...guard, async (req, res) => {
    const { job_id, date_from, date_to } = req.query;
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    // date_from / date_to were accepted but ignored before; they now filter.
    const args = [hrId, job_id || null, date_from || null, date_to || null];
    const scope = '(j.hr_id = $1 OR $1::uuid IS NULL) AND ($2::uuid IS NULL OR j.job_id = $2)';
    const dateScope = (col) =>
        `($3::date IS NULL OR ${col} >= $3::date) AND ($4::date IS NULL OR ${col} < $4::date + INTERVAL '1 day')`;

    try {
        const [appOverTime, scoreDist, avgScores, topJobs, confidence, funnel] = await Promise.all([
            pool.query(
                `SELECT DATE(a.applied_at) AS date, COUNT(*) AS count
                   FROM applications a
                   JOIN jobs j ON j.job_id=a.job_id
                  WHERE ${scope} AND ${dateScope('a.applied_at')}
                    AND a.applied_at >= NOW() - INTERVAL '90 days'
                  GROUP BY DATE(a.applied_at) ORDER BY date ASC`,
                args
            ),
            pool.query(
                `SELECT CASE
                          WHEN final_score < 30 THEN '0-30'
                          WHEN final_score < 50 THEN '30-50'
                          WHEN final_score < 70 THEN '50-70'
                          WHEN final_score < 90 THEN '70-90'
                          ELSE '90-100'
                        END AS range, COUNT(*) AS count
                   FROM scores s JOIN jobs j ON j.job_id=s.job_id
                  WHERE ${scope} AND ${dateScope('s.generated_at')}
                  GROUP BY 1 ORDER BY 1`,
                args
            ),
            pool.query(
                `SELECT AVG(s.nlp_score) AS nlp, AVG(s.emotion_score) AS emotion,
                        AVG(s.voice_score) AS voice, AVG(s.final_score) AS final,
                        AVG(NULLIF(s.wpm,0)) AS wpm, AVG(NULLIF(s.clarity_score,0)) AS clarity,
                        COUNT(*)::int AS scored
                   FROM scores s JOIN jobs j ON j.job_id=s.job_id
                  WHERE ${scope} AND ${dateScope('s.generated_at')}`,
                args
            ),
            pool.query(
                `SELECT j.title AS job_title, COUNT(*) AS application_count
                   FROM applications a JOIN jobs j ON j.job_id=a.job_id
                  WHERE ${scope} AND ${dateScope('a.applied_at')}
                  GROUP BY j.title ORDER BY 2 DESC LIMIT 5`,
                args
            ),
            // Real Confident vs Not Confident split. This used to be four invented
            // percentages; the model only ever produces these two classes.
            pool.query(
                `SELECT s.confidence_label AS label, COUNT(*)::int AS count
                   FROM scores s JOIN jobs j ON j.job_id=s.job_id
                  WHERE ${scope} AND ${dateScope('s.generated_at')}
                  GROUP BY s.confidence_label`,
                args
            ),
            pool.query(
                `SELECT COUNT(*)::int AS applied,
                        COUNT(*) FILTER (WHERE iv.status='completed')::int AS interviewed,
                        COUNT(*) FILTER (WHERE s.score_id IS NOT NULL)::int AS scored,
                        COUNT(*) FILTER (WHERE s.is_shortlisted)::int AS shortlisted,
                        COUNT(*) FILTER (WHERE a.status='rejected')::int AS rejected,
                        COUNT(*) FILTER (WHERE a.status='selected')::int AS selected
                   FROM applications a
                   JOIN jobs j ON j.job_id=a.job_id
              LEFT JOIN interviews iv ON iv.application_id=a.application_id
              LEFT JOIN scores s ON s.interview_id=iv.interview_id
                  WHERE ${scope} AND ${dateScope('a.applied_at')}`,
                args
            ),
        ]);

        const labelled = confidence.rows.filter(r => r.label);
        const totalLabelled = labelled.reduce((sum, r) => sum + r.count, 0);
        const share = (label) => {
            const row = labelled.find(r => r.label === label);
            return totalLabelled > 0 ? Math.round(((row?.count ?? 0) / totalLabelled) * 1000) / 10 : 0;
        };
        const unclassified = confidence.rows.find(r => !r.label)?.count ?? 0;

        const avg = avgScores.rows[0];
        return res.json({
            applications_over_time: appOverTime.rows.map(r => ({ date: r.date, count: parseInt(r.count, 10) })),
            score_distribution: scoreDist.rows.map(r => ({ range: r.range, count: parseInt(r.count, 10) })),
            // Exactly two classes, measured — matching what the model outputs.
            emotion_breakdown: [
                { emotion: 'Confident', percentage: share('Confident'), count: labelled.find(r => r.label === 'Confident')?.count ?? 0 },
                { emotion: 'Not Confident', percentage: share('Not Confident'), count: labelled.find(r => r.label === 'Not Confident')?.count ?? 0 },
            ],
            confidence_meta: { classified: totalLabelled, unclassified },
            top_jobs: topJobs.rows.map(r => ({ job_title: r.job_title, application_count: parseInt(r.application_count, 10) })),
            avg_scores: {
                nlp: round1(num(avg?.nlp)) ?? 0,
                emotion: round1(num(avg?.emotion)) ?? 0,
                voice: round1(num(avg?.voice)) ?? 0,
                final: round1(num(avg?.final)) ?? 0,
                wpm: round1(num(avg?.wpm)),
                clarity: round1(num(avg?.clarity)),
                scored: avg?.scored ?? 0,
            },
            funnel: funnel.rows[0] ?? { applied: 0, interviewed: 0, scored: 0, shortlisted: 0, selected: 0, rejected: 0 },
        });
    } catch (err) {
        console.error('[GET /api/hr/analytics]', err.message);
        return res.status(500).json({ detail: 'Failed to load analytics.' });
    }
});

export default router;
