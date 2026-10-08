// backend/routes/scores.js — AI scoring and leaderboard endpoints
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { autoShortlist, getShortlistPct } from '../utils/ranking.js';

const router = Router();

/**
 * Numeric columns come back from `pg` as strings, and any of them can be NULL when
 * the matching modality could not be measured. `parseFloat(null)` is NaN, which
 * JSON-encodes to `null` by accident — this makes the null explicit instead.
 */
const num = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
};

/** Owner of the interview, recruiter who owns the job, or an admin. */
const canRead = (user, candidateId, hrId) =>
    user.role === 'admin' || user.userId === candidateId || user.userId === hrId;

// GET /api/scores/interviews/:interviewId — single interview score
router.get('/interviews/:interviewId', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT s.*, iv.status AS interview_status, iv.candidate_id AS iv_candidate_id,
                    j.hr_id
               FROM scores s
               JOIN interviews iv ON iv.interview_id = s.interview_id
               JOIN jobs j ON j.job_id = s.job_id
              WHERE s.interview_id = $1`,
            [req.params.interviewId]
        );

        if (rows.length === 0) {
            // Interview exists but the AI has not produced a score yet — that is a
            // legitimate state, not a 404, so the client can keep polling.
            const { rows: ivRows } = await pool.query(
                `SELECT iv.status, iv.candidate_id, j.hr_id,
                        aj.status AS analysis_status, aj.error AS analysis_error
                   FROM interviews iv
                   JOIN jobs j ON j.job_id = iv.job_id
              LEFT JOIN analysis_jobs aj ON aj.interview_id = iv.interview_id
                  WHERE iv.interview_id = $1`,
                [req.params.interviewId]
            );
            if (ivRows.length === 0) return res.status(404).json({ detail: 'Interview not found.' });
            if (!canRead(req.user, ivRows[0].candidate_id, ivRows[0].hr_id)) {
                return res.status(403).json({ detail: 'You do not have access to this interview.' });
            }
            return res.json({
                status: 'pending',
                analysis_status: ivRows[0].analysis_status ?? 'pending',
                analysis_error: ivRows[0].analysis_error ?? null,
                message: 'AI is still processing your interview. Check back soon.',
            });
        }

        const s = rows[0];
        // A candidate may only read their own score; an HR manager only the scores on
        // their own jobs. Previously any authenticated user could read any interview.
        if (!canRead(req.user, s.iv_candidate_id, s.hr_id)) {
            return res.status(403).json({ detail: 'You do not have access to this interview.' });
        }

        return res.json({
            candidate_id: s.candidate_id,
            job_id: s.job_id,
            interview_id: s.interview_id,
            aggregate_score: num(s.aggregate_score),
            final_score: num(s.final_score),
            nlp_score: num(s.nlp_score),
            emotion_score: num(s.emotion_score),
            voice_score: num(s.voice_score),
            confidence_score: num(s.confidence_score),
            confidence_label: s.confidence_label ?? null,
            wpm: num(s.wpm),
            clarity_score: num(s.clarity_score),
            fluency_score: num(s.fluency_score),
            grammar_score: num(s.grammar_score),
            completeness_score: num(s.completeness_score),
            similarity_score: num(s.similarity_score),
            rank: s.rank,
            is_shortlisted: s.is_shortlisted === true,
            interview_status: s.interview_status,
            generated_at: s.generated_at,
        });
    } catch (err) {
        console.error('[GET /api/scores/interviews/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch score.' });
    }
});

// GET /api/scores/jobs/:jobId/leaderboard — ranked candidates
router.get('/jobs/:jobId/leaderboard', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const size = Math.min(200, Math.max(1, parseInt(req.query.size, 10) || 20));
    const offset = (page - 1) * size;

    // An HR manager may only read a leaderboard for a job they own; admins see all.
    // Without this any recruiter could enumerate another company's candidates.
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;

    try {
        const { rows: jobRows } = await pool.query(
            `SELECT j.job_id, j.title, j.status
               FROM jobs j
              WHERE j.job_id = $1 AND (j.hr_id = $2 OR $2::uuid IS NULL)`,
            [req.params.jobId, hrId]
        );
        if (jobRows.length === 0) return res.status(404).json({ detail: 'Job not found.' });
        const job = jobRows[0];

        // The cutoff percentage lives in ai_config (per-job row, else the global
        // one) — the leaderboard shows it so the recruiter can see which rows the
        // advisory recommendations cover.
        const shortlistPct = await getShortlistPct(job.job_id);

        const { rows } = await pool.query(
            `SELECT s.rank, s.candidate_id, s.interview_id,
                    u.name AS candidate_name, u.email AS candidate_email,
                    s.final_score, s.nlp_score, s.emotion_score, s.voice_score,
                    s.confidence_label, s.confidence_score, s.wpm,
                    s.is_shortlisted, s.generated_at,
                    a.status AS application_status,
                    COUNT(*) OVER() ::int AS total_count
               FROM scores s
               JOIN users u ON u.user_id = s.candidate_id
          LEFT JOIN interviews iv ON iv.interview_id = s.interview_id
          LEFT JOIN applications a ON a.application_id = iv.application_id
              WHERE s.job_id = $1
              ORDER BY s.final_score DESC NULLS LAST, s.generated_at ASC
              LIMIT $2 OFFSET $3`,
            [req.params.jobId, size, offset]
        );

        return res.json({
            job: { job_id: job.job_id, title: job.title, status: job.status },
            shortlist_pct: shortlistPct,
            items: rows.map((r, i) => ({
                // s.rank is set by recalcRanks; the positional fallback keeps the
                // column populated for a score row written before ranks were run.
                rank: r.rank ?? offset + i + 1,
                candidate_id: r.candidate_id,
                candidate_name: r.candidate_name,
                candidate_email: r.candidate_email,
                interview_id: r.interview_id,
                final_score: num(r.final_score),
                nlp_score: num(r.nlp_score),
                emotion_score: num(r.emotion_score),
                voice_score: num(r.voice_score),
                confidence_score: num(r.confidence_score),
                confidence_label: r.confidence_label ?? null,
                wpm: num(r.wpm),
                is_shortlisted: r.is_shortlisted === true,
                application_status: r.application_status ?? null,
                generated_at: r.generated_at,
            })),
            total: rows[0]?.total_count ?? 0,
            page,
            size,
        });
    } catch (err) {
        console.error('[GET /api/scores/jobs/:jobId/leaderboard]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch leaderboard.' });
    }
});

/**
 * POST /api/scores/jobs/:jobId/auto-shortlist — suggest the top N% for HR review.
 * Legacy endpoint name; never mutates shortlist flags or application decisions.
 */
router.post('/jobs/:jobId/auto-shortlist', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
    const pct = req.body?.pct === undefined ? undefined : Number(req.body.pct);

    if (pct !== undefined && (!Number.isFinite(pct) || pct <= 0 || pct > 100)) {
        return res.status(400).json({ detail: 'Percentage must be between 1 and 100.' });
    }

    try {
        const { rows } = await pool.query(
            'SELECT job_id FROM jobs WHERE job_id=$1 AND (hr_id=$2 OR $2::uuid IS NULL)',
            [req.params.jobId, hrId]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });

        const result = await autoShortlist(req.params.jobId, { pct });
        return res.json({
            ...result,
            message: result.total === 0
                ? 'No scored candidates to recommend yet.'
                : `${result.recommended} candidates recommended for review. HR must record each decision.`,
        });
    } catch (err) {
        console.error('[POST /api/scores/jobs/:jobId/auto-shortlist]', err.message);
        return res.status(500).json({ detail: 'Failed to load candidate suggestions.' });
    }
});

export default router;
