// backend/routes/interviews.js — Interview management endpoints
import { Router } from 'express';
import { randomUUID } from 'crypto';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { broadcastNotification } from '../utils/websocket.js';
import { markAwaitingReview } from '../utils/applicationDecisions.js';
import { assertAnalysisReady } from '../utils/analysisClient.js';
import { getAnalysisSettings } from '../utils/analysisSettings.js';
import { isGradingInstruction } from '../utils/referenceAnswers.js';
import { isUuid, validateSessionEventBatch, saveSessionEvents } from '../utils/sessionEvents.js';
import {
    ANALYSIS_STEPS,
    enqueueAnalysis,
    runAnalysisDetached,
} from '../utils/analysisRunner.js';

const router = Router();

router.post('/:id/events', requireAuth, requireRole('candidate'), async (req, res) => {
    const error = validateSessionEventBatch(req.body);
    if (!isUuid(req.params.id) || error) return res.status(400).json({ detail: error || 'Invalid interview id.' });
    try {
        const { status, ...result } = await saveSessionEvents(pool, req.params.id, req.user, req.body);
        return res.status(status).json(result);
    } catch (err) {
        console.error('[interview events]', err.message);
        return res.status(500).json({ detail: 'Could not save session observations.' });
    }
});

router.get('/:id/events', requireAuth, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ detail: 'Invalid interview id.' });
    try {
        const access = await assertInterviewAccess(req.params.id, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });
        const { rows } = await pool.query(`SELECT event_id AS "eventId", kind, elapsed_ms AS "elapsedMs",
            received_at AS "receivedAt" FROM interview_session_events WHERE interview_id=$1
            ORDER BY received_at, elapsed_ms, event_id LIMIT 1000`, [req.params.id]);
        return res.json(rows);
    } catch (err) {
        console.error('[interview events]', err.message);
        return res.status(500).json({ detail: 'Could not load session observations.' });
    }
});

// Scores come from the Python AI service analysing the actual recording. There is
// deliberately no fallback score generator here: an interview the AI could not
// analyse is reported as `failed` and retried, never filled in with a guess.

/** Rows a candidate may read; HR may read their own job's, admin anything. */
const assertInterviewAccess = async (interviewId, user) => {
    const { rows } = await pool.query(
        `SELECT iv.interview_id, iv.candidate_id, iv.job_id, iv.status, j.hr_id
           FROM interviews iv
           JOIN jobs j ON j.job_id = iv.job_id
          WHERE iv.interview_id = $1`,
        [interviewId]
    );
    if (rows.length === 0) return { ok: false, status: 404, detail: 'Interview not found.' };
    const row = rows[0];
    const allowed =
        user.role === 'admin' ||
        (user.role === 'candidate' && row.candidate_id === user.userId) ||
        (user.role === 'hr_manager' && row.hr_id === user.userId);
    if (!allowed) return { ok: false, status: 403, detail: 'You do not have access to this interview.' };
    return { ok: true, row };
};

// GET /api/interviews — list for current user
router.get('/', requireAuth, async (req, res) => {
    const { status } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (req.user.role === 'candidate') {
        conditions.push(`iv.candidate_id = $${idx}`); params.push(req.user.userId); idx++;
    } else if (req.user.role === 'hr_manager') {
        conditions.push(`j.hr_id = $${idx}`); params.push(req.user.userId); idx++;
    }
    if (status) { conditions.push(`iv.status = $${idx}`); params.push(status); idx++; }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
    try {
        const { rows } = await pool.query(
            `SELECT iv.*, j.title AS job_title,
              COALESCE(co.name,'RecruitaX Corp') AS company,
              u.name AS candidate_name,
              s.final_score, s.confidence_label,
              aj.status AS analysis_status,
              (SELECT COUNT(*)::int FROM interview_questions iq
                WHERE iq.interview_id = iv.interview_id) AS question_count,
              (SELECT COUNT(*)::int FROM responses r
                WHERE r.interview_id = iv.interview_id) AS answered_count,
              (SELECT COALESCE(MAX(q.time_limit_secs), 120)::int
                 FROM interview_questions iq
                 JOIN questions q ON q.question_id = iq.question_id
                WHERE iq.interview_id = iv.interview_id) AS time_limit_secs
       FROM interviews iv
       JOIN jobs j ON j.job_id = iv.job_id
       LEFT JOIN companies co ON co.company_id = j.company_id
       JOIN users u ON u.user_id = iv.candidate_id
       LEFT JOIN scores s ON s.interview_id = iv.interview_id
       LEFT JOIN analysis_jobs aj ON aj.interview_id = iv.interview_id
       ${where}
       ORDER BY COALESCE(iv.completed_at, iv.scheduled_at, iv.created_at) DESC`,
            params
        );

        return res.json(rows.map(r => ({
            id: r.interview_id,
            jobId: r.job_id,
            jobTitle: r.job_title,
            company: r.company,
            candidateId: r.candidate_id,
            candidateName: r.candidate_name,
            status: r.status,
            scheduledAt: r.scheduled_at,
            completedAt: r.completed_at,
            // Real counts from the join table — these two used to be hardcoded to
            // 120 and 5, so the UI showed the wrong length for every interview.
            timeLimitPerQuestion: r.time_limit_secs,
            totalQuestions: r.question_count,
            answeredQuestions: r.answered_count,
            sessionId: r.session_id,
            score: r.final_score === null ? null : Number.parseFloat(r.final_score),
            confidenceLabel: r.confidence_label ?? null,
            analysisStatus: r.analysis_status ?? (r.final_score !== null ? 'completed' : null),
        })));
    } catch (err) {
        console.error('[GET /api/interviews]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch interviews.' });
    }
});

// GET /api/interviews/:id
router.get('/:id', requireAuth, async (req, res) => {
    try {
        const access = await assertInterviewAccess(req.params.id, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });
        const { rows } = await pool.query(
            `SELECT iv.*, j.title AS job_title,
              COALESCE(co.name,'RecruitaX Corp') AS company,
              u.name AS candidate_name,
              (SELECT COUNT(*)::int FROM interview_questions iq WHERE iq.interview_id=iv.interview_id) AS question_count,
              (SELECT COALESCE(MAX(q.time_limit_secs),120)::int
                 FROM interview_questions iq JOIN questions q ON q.question_id=iq.question_id
                WHERE iq.interview_id=iv.interview_id) AS time_limit_secs
       FROM interviews iv
       JOIN jobs j ON j.job_id = iv.job_id
       LEFT JOIN companies co ON co.company_id = j.company_id
       JOIN users u ON u.user_id = iv.candidate_id
       WHERE iv.interview_id = $1`,
            [req.params.id]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Interview not found.' });
        const r = rows[0];
        return res.json({
            id: r.interview_id, jobId: r.job_id, jobTitle: r.job_title,
            company: r.company, candidateId: r.candidate_id, candidateName: r.candidate_name,
            status: r.status, scheduledAt: r.scheduled_at, completedAt: r.completed_at,
            timeLimitPerQuestion: r.time_limit_secs, totalQuestions: r.question_count, sessionId: r.session_id,
        });
    } catch (err) {
        console.error('[GET /api/interviews/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch interview.' });
    }
});

// POST /api/interviews/:id/start
router.post('/:id/start', requireAuth, requireRole('candidate'), async (req, res) => {
    try {
        // Check invitation/ownership before contacting the private AI service.
        const eligible = await pool.query(
            `SELECT iv.interview_id FROM interviews iv
             JOIN applications a ON a.application_id=iv.application_id
             WHERE iv.interview_id=$1 AND iv.candidate_id=$2
               AND a.interview_approved_at IS NOT NULL
               AND iv.status IN ('scheduled', 'in_progress')`,
            [req.params.id, req.user.userId],
        );
        if (!eligible.rows.length) return res.status(409).json({ detail: 'This interview is not available to start. Wait for an HR invitation.' });
        await assertAnalysisReady(await getAnalysisSettings());
        const sessionId = randomUUID();
        const { rows } = await pool.query(
            `UPDATE interviews iv SET status='in_progress', session_id=$1
       FROM applications a
       WHERE iv.interview_id=$2 AND iv.candidate_id=$3
         AND iv.application_id=a.application_id
         AND a.interview_approved_at IS NOT NULL
         AND iv.status IN ('scheduled', 'in_progress')
       RETURNING *`,
            [sessionId, req.params.id, req.user.userId]
        );
        if (rows.length === 0) return res.status(409).json({ detail: 'This interview is not available to start. Wait for an HR invitation.' });
        return res.json({ sessionId });
    } catch (err) {
        console.error('[POST /api/interviews/:id/start]', err.message);
        if (err.status === 503) return res.status(503).json({ detail: err.message, code: err.code });
        return res.status(500).json({ detail: 'Failed to start interview.' });
    }
});

// POST /api/interviews/:id/complete
// Marks the interview finished and hands it to the AI pipeline. Returns 202
// immediately: CPU inference takes 30-90 s per answer, so the candidate's
// processing screen follows progress over the WebSocket / GET :id/status instead
// of holding an HTTP request open for several minutes.
router.post('/:id/complete', requireAuth, async (req, res) => {
    const interviewId = req.params.id;
    try {
        const access = await assertInterviewAccess(interviewId, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });
        if (req.user.role !== 'candidate' || access.row.candidate_id !== req.user.userId) {
            return res.status(403).json({ detail: 'Only the invited candidate can complete this interview.' });
        }

        const { rows: countRows } = await pool.query(
            `SELECT
                (SELECT COUNT(*)::int FROM interview_questions WHERE interview_id=$1) AS expected,
                (SELECT COUNT(*)::int FROM responses WHERE interview_id=$1) AS submitted`,
            [interviewId]
        );
        const expectedCount = countRows[0]?.expected ?? 0;
        const answerCount = countRows[0]?.submitted ?? 0;
        if (expectedCount === 0) return res.status(409).json({ detail: 'This interview has no assigned questions.' });
        if (answerCount < expectedCount) {
            return res.status(409).json({
                detail: `All ${expectedCount} answers must upload before completing the interview. ${answerCount} uploaded so far.`,
                expected_answers: expectedCount,
                uploaded_answers: answerCount,
            });
        }

        const { rows: ivRows } = await pool.query(
            `UPDATE interviews SET status='completed', completed_at=NOW()
              WHERE interview_id=$1 AND status='in_progress' RETURNING *`,
            [interviewId]
        );
        if (ivRows.length === 0) return res.status(409).json({ detail: 'Interview is not in progress.' });
        const iv = ivRows[0];

        await markAwaitingReview(iv.application_id);
        await enqueueAnalysis(interviewId);
        broadcastNotification(iv.candidate_id, {
            type: 'ai_processing_started',
            interviewId,
            message: 'Interview received — analysis queued.',
            steps: ANALYSIS_STEPS.map(name => ({ name, done: false })),
        });

        // Detached so the response is not blocked; the runner records its own
        // failures on analysis_jobs rather than throwing into the request.
        runAnalysisDetached(interviewId);

        return res.status(202).json({
            message: 'Interview completed. AI analysis has started.',
            status: 'queued',
            responses: answerCount,
        });
    } catch (err) {
        console.error('[POST /api/interviews/:id/complete]', err.message);
        return res.status(500).json({ detail: 'Failed to complete interview.' });
    }
});

// POST /api/interviews/:id/reanalyze — retry a failed or stale analysis
router.post('/:id/reanalyze', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const interviewId = req.params.id;
    try {
        const access = await assertInterviewAccess(interviewId, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });
        if (access.row.status !== 'completed') return res.status(409).json({ detail: 'Only a completed interview can be re-analyzed.' });

        const { rows } = await pool.query(
            'SELECT status FROM analysis_jobs WHERE interview_id = $1',
            [interviewId]
        );
        if (['queued', 'running'].includes(rows[0]?.status)) {
            return res.status(409).json({ detail: 'Analysis is already running for this interview.' });
        }

        // Preserve saved answers and the previous failure if the service is down.
        await assertAnalysisReady(await getAnalysisSettings());

        // Clear the previous per-answer verdicts so a partial retry cannot leave
        // stale scores mixed in with fresh ones.
        await pool.query(
            `UPDATE responses SET analysis_status = 'pending', analysis_error = NULL
              WHERE interview_id = $1`,
            [interviewId]
        );
        await enqueueAnalysis(interviewId);
        runAnalysisDetached(interviewId);

        return res.status(202).json({ message: 'Re-analysis started.', status: 'queued' });
    } catch (err) {
        console.error('[POST /api/interviews/:id/reanalyze]', err.message);
        if (err.status === 503) return res.status(503).json({ detail: err.message, code: err.code });
        return res.status(500).json({ detail: 'Failed to start re-analysis.' });
    }
});

// GET /api/interviews/:id/status — real progress, derived from the database
router.get('/:id/status', requireAuth, async (req, res) => {
    try {
        const access = await assertInterviewAccess(req.params.id, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });

        const { rows } = await pool.query(
            `SELECT iv.status,
                    aj.status   AS analysis_status,
                    aj.stage,
                    aj.progress,
                    aj.error,
                    s.final_score,
                    -- A step is done only if an answer actually carries that
                    -- modality's score, so the UI cannot claim work never done.
                    EXISTS (SELECT 1 FROM responses r
                             WHERE r.interview_id = iv.interview_id AND r.nlp_score     IS NOT NULL) AS nlp_done,
                    EXISTS (SELECT 1 FROM responses r
                             WHERE r.interview_id = iv.interview_id AND r.emotion_score IS NOT NULL) AS emotion_done,
                    EXISTS (SELECT 1 FROM responses r
                             WHERE r.interview_id = iv.interview_id AND r.voice_score   IS NOT NULL) AS voice_done
               FROM interviews iv
          LEFT JOIN analysis_jobs aj ON aj.interview_id = iv.interview_id
          LEFT JOIN scores s         ON s.interview_id  = iv.interview_id
              WHERE iv.interview_id = $1`,
            [req.params.id]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Interview not found.' });

        const r = rows[0];
        const analysisStatus = r.analysis_status ?? (r.final_score !== null ? 'completed' : 'pending');
        const scored = r.final_score !== null;

        return res.json({
            status: r.status,
            analysisStatus,
            stage: r.stage ?? null,
            progress: r.progress !== null && r.progress !== undefined
                ? Number.parseFloat(r.progress)
                : (analysisStatus === 'completed' ? 100 : 0),
            error: r.error ?? null,
            finalScore: scored ? Number.parseFloat(r.final_score) : null,
            steps: [
                { name: 'NLP Analysis', done: r.nlp_done },
                { name: 'Final Scoring', done: scored && analysisStatus === 'completed' },
            ],
        });
    } catch (err) {
        console.error('[GET /api/interviews/:id/status]', err.message);
        return res.status(500).json({ detail: 'Server error.' });
    }
});

// GET /api/interviews/:id/questions
//
// Deliberately does NOT return `model_answer`. The NLP score is the cosine
// similarity between the candidate's transcript and that model answer, so
// shipping it to the candidate's browser mid-interview would hand them the
// answer key. HR reads model answers through the feedback/review endpoints
// instead, after the interview is over.
router.get('/:id/questions', requireAuth, async (req, res) => {
    const interviewId = req.params.id;
    try {
        const { rows: ivRows } = await pool.query(
            `SELECT iv.candidate_id, j.hr_id, iv.status, a.interview_approved_at
               FROM interviews iv
               JOIN jobs j ON j.job_id = iv.job_id
               JOIN applications a ON a.application_id = iv.application_id
              WHERE iv.interview_id = $1`,
            [interviewId]
        );
        if (ivRows.length === 0) return res.status(404).json({ detail: 'Interview not found.' });

        const { candidate_id: candidateId, hr_id: hrId } = ivRows[0];
        const allowed = req.user.role === 'admin'
            || req.user.userId === candidateId
            || req.user.userId === hrId;
        if (!allowed) return res.status(403).json({ detail: 'Not authorised for this interview.' });
        if (!ivRows[0].interview_approved_at || ivRows[0].status === 'cancelled') {
            return res.status(409).json({ detail: 'This interview has not been approved by HR.' });
        }

        const projection = `q.question_id AS id, q.question_text AS text, q.category,
                            q.difficulty, q.time_limit_secs`;

        const { rows } = await pool.query(
            `SELECT ${projection}
       FROM interview_questions iq
       JOIN questions q ON q.question_id = iq.question_id
       WHERE iq.interview_id = $1
       ORDER BY iq.position ASC`,
            [interviewId]
        );
        if (rows.length > 0) return res.json(rows);

        return res.status(409).json({
            detail: 'This interview has no job-specific question template. Ask the recruiter to configure the job and send a new invitation.',
        });
    } catch (err) {
        console.error('[GET /api/interviews/:id/questions]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch questions.' });
    }
});

// Shared per-answer projection for the feedback and responses endpoints.
const ANSWER_SELECT = `
    SELECT r.response_id, r.question_id, r.video_url, r.submitted_at,
           r.transcript, r.duration_secs,
           r.nlp_score, r.emotion_score, r.voice_score, r.question_score,
           r.confidence_label, r.analysis_status, r.analysis_error,
           r.emotion_timeline, r.prosody, r.nlp_detail,
           q.question_text, q.model_answer, q.category, q.difficulty,
           COALESCE(iq.position, 999) AS position
      FROM responses r
      JOIN questions q ON q.question_id = r.question_id
 LEFT JOIN interview_questions iq
           ON iq.interview_id = r.interview_id AND iq.question_id = r.question_id
     WHERE r.interview_id = $1
     ORDER BY position ASC, r.submitted_at ASC`;

const numOrNull = (value) => {
    if (value === null || value === undefined) return null;
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
};
const numOrZero = (value) => numOrNull(value) ?? 0;

const mapAnswer = (row, index) => ({
    responseId: row.response_id,
    questionId: row.question_id,
    position: index + 1,
    question: row.question_text,
    modelAnswer: row.model_answer || undefined,
    category: row.category,
    difficulty: row.difficulty,
    transcript: row.transcript || '',
    videoUrl: row.video_url || null,
    durationSecs: numOrNull(row.duration_secs),
    score: numOrZero(row.question_score),
    nlpScore: numOrZero(row.nlp_score),
    emotionScore: numOrZero(row.emotion_score),
    voiceScore: numOrZero(row.voice_score),
    confidenceLabel: row.confidence_label || null,
    wpm: numOrNull(row.prosody?.diagnostics?.audio?.words_per_minute),
    analysisStatus: row.analysis_status || 'pending',
    analysisError: row.analysis_error || null,
    submittedAt: row.submitted_at,
    diagnostics: row.prosody?.diagnostics ?? null,
    referenceWarning: isGradingInstruction(row.model_answer) ? 'This reference contains grading instructions rather than an example answer. Any existing similarity score needs HR review.' : null,
});

// GET /api/interviews/:id/feedback — everything both result screens render
router.get('/:id/feedback', requireAuth, async (req, res) => {
    const interviewId = req.params.id;
    try {
        const access = await assertInterviewAccess(interviewId, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });

        const { rows } = await pool.query(
            `SELECT iv.interview_id, iv.job_id, iv.candidate_id, iv.status, iv.completed_at,
                    j.title AS job_title, j.nlp_weight, j.emotion_weight, j.voice_weight,
                    COALESCE(co.name, 'RecruitaX Corp') AS company,
                    u.name AS candidate_name,
                    aj.status AS analysis_status, aj.error AS analysis_error,
                    s.*, a.status AS application_status, a.reviewed_at, a.decision_reason
               FROM interviews iv
               JOIN jobs j    ON j.job_id = iv.job_id
               JOIN applications a ON a.application_id=iv.application_id
          LEFT JOIN companies co ON co.company_id = j.company_id
               JOIN users u   ON u.user_id = iv.candidate_id
          LEFT JOIN analysis_jobs aj ON aj.interview_id = iv.interview_id
          LEFT JOIN scores s         ON s.interview_id  = iv.interview_id
              WHERE iv.interview_id = $1`,
            [interviewId]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Interview not found.' });

        const r = rows[0];
        const scored = r.final_score !== null && r.final_score !== undefined;
        const explain = r.explainability ?? null;

        // Weights actually used are recorded on the score row; fall back to the
        // job's configured weights for an interview that has not been scored yet.
        const weights = explain?.weights ?? {
            nlp: numOrZero(r.nlp_weight),
            emotion: numOrZero(r.emotion_weight),
            voice: numOrZero(r.voice_weight),
        };

        const { rows: answerRows } = await pool.query(ANSWER_SELECT, [interviewId]);

        return res.json({
            interviewId: r.interview_id,
            jobId: r.job_id,
            jobTitle: r.job_title,
            company: r.company,
            candidateId: r.candidate_id,
            candidateName: r.candidate_name,
            completedAt: r.completed_at,
            applicationStatus: r.application_status,
            reviewedAt: r.reviewed_at,
            decisionReason: r.decision_reason,
            analysisStatus: r.analysis_status ?? (scored ? 'completed' : 'pending'),
            analysisError: r.analysis_error ?? null,
            scored,

            finalScore: numOrZero(r.final_score),
            nlpScore: numOrZero(r.nlp_score),
            emotionScore: numOrZero(r.emotion_score),
            voiceScore: numOrZero(r.voice_score),
            nlpWeight: numOrZero(weights.nlp),
            emotionWeight: numOrZero(weights.emotion),
            voiceWeight: numOrZero(weights.voice),

            confidence: numOrZero(r.confidence_score),
            confidenceLabel: r.confidence_label || null,
            confidentPct: numOrZero(r.confident_pct),
            notConfidentPct: numOrZero(r.not_confident_pct),

            wpm: numOrZero(r.wpm),
            clarity: numOrZero(r.clarity_score),
            fluency: numOrNull(r.fluency_score),
            grammar: numOrZero(r.grammar_score),
            completeness: numOrZero(r.completeness_score),
            similarity: numOrZero(r.similarity_score),

            rank: r.rank ?? null,
            isShortlisted: Boolean(r.is_shortlisted),
            aiSummary: r.ai_summary || '',
            // Per-modality availability and contributions, so the UI can show
            // "not measurable" rather than presenting an unmeasured 0 as a score.
            explainability: explain,
            questionBreakdown: answerRows.map((row, index) => ({ ...mapAnswer(row, index),
                modelAnswer: req.user.role === 'candidate' ? undefined : row.model_answer })),
        });
    } catch (err) {
        console.error('[GET /api/interviews/:id/feedback]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch feedback.' });
    }
});

// GET /api/interviews/:id/responses — per-answer playback + transcript for review
router.get('/:id/responses', requireAuth, async (req, res) => {
    try {
        const access = await assertInterviewAccess(req.params.id, req.user);
        if (!access.ok) return res.status(access.status).json({ detail: access.detail });

        const { rows } = await pool.query(ANSWER_SELECT, [req.params.id]);
        return res.json(rows.map((row, index) => ({ ...mapAnswer(row, index),
            modelAnswer: req.user.role === 'candidate' ? undefined : row.model_answer })));
    } catch (err) {
        console.error('[GET /api/interviews/:id/responses]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch responses.' });
    }
});

// PATCH /api/interviews/:id/reschedule
router.patch('/:id/reschedule', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const { scheduledAt } = req.body;
    if (!scheduledAt) return res.status(400).json({ detail: 'scheduledAt is required.' });
    const parsedDate = new Date(scheduledAt);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
        return res.status(400).json({ detail: 'scheduledAt must be a future date and time.' });
    }
    try {
        const hrId = req.user.role === 'hr_manager' ? req.user.userId : null;
        const { rows } = await pool.query(
            `UPDATE interviews iv SET scheduled_at=$1, status='scheduled', session_id=NULL
               FROM jobs j
              WHERE iv.interview_id=$2 AND iv.job_id=j.job_id
                AND (j.hr_id=$3 OR $3::uuid IS NULL)
                AND iv.status='scheduled'
              RETURNING iv.candidate_id, iv.job_id`,
            [parsedDate.toISOString(), req.params.id, hrId]
        );
        if (rows.length === 0) return res.status(409).json({ detail: 'Only a scheduled interview on one of your jobs can be rescheduled.' });

        // Notify candidate about reschedule
        if (rows.length > 0) {
            const jobTitle = (await pool.query('SELECT title FROM jobs WHERE job_id=$1', [rows[0].job_id])).rows[0]?.title || 'job';
            await pool.query(
                `INSERT INTO notifications(user_id, type, message, action_url) VALUES($1, 'interview_rescheduled', $2, $3)`,
                [rows[0].candidate_id, `Your interview for ${jobTitle} has been rescheduled.`,
                `/candidate/interview/live/${req.params.id}`]
            );
        }
        return res.json({ message: 'Interview rescheduled.' });
    } catch (err) {
        return res.status(500).json({ detail: 'Failed to reschedule.' });
    }
});

// POST /api/interviews/practice/complete — no-op for practice sessions
router.post('/practice/complete', requireAuth, async (req, res) => {
    return res.json({ message: 'Practice session completed. No score recorded.' });
});

export default router;
