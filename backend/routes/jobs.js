// backend/routes/jobs.js — Job posting and application endpoints
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { generateInterviewTemplate } from '../utils/aiService.js';
import { isGradingInstruction } from '../utils/referenceAnswers.js';

const router = Router();
const JOB_TYPES = new Set(['Full-time', 'Part-time', 'Contract', 'Remote']);
const JOB_STATUSES = new Set(['active', 'draft', 'closed']);
const MAX_PAGE_SIZE = 100;
const MIN_TEMPLATE_QUESTIONS = 1;
const MAX_TEMPLATE_QUESTIONS = 10;
const QUESTION_TIME_MIN_SECS = 60;
const QUESTION_TIME_MAX_SECS = 180;

const parsePagination = (pageValue, pageSizeValue, fallbackSize) => {
    const page = Number.parseInt(String(pageValue ?? 1), 10);
    const pageSize = Number.parseInt(String(pageSizeValue ?? fallbackSize), 10);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
        return null;
    }
    return { page, pageSize, offset: (page - 1) * pageSize };
};

const normaliseList = (value) => {
    if (!Array.isArray(value)) return null;
    const items = value
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
    return [...new Set(items)];
};

// HR supplies the question, difficulty and time limit. This private, role-aware
// reference is generated only for answer-content comparison. Candidates never
// see it and it never makes a hiring decision.
const automaticReferenceAnswer = (questionText, jobTitle) => {
    const role = String(jobTitle || 'this role').trim().slice(0, 160) || 'this role';
    return `For the ${role} role, I would address this scenario by clarifying the expected outcome, applying the relevant role skills in clear steps, checking the result against the requirements, and communicating risks or follow-up actions. Scenario focus: ${questionText}`;
};

/** A recruiter-owned, immutable-per-interview scoring blueprint. */
export const normaliseInterviewTemplate = (value, jobTitle) => {
    if (!Array.isArray(value)) return { items: null, error: 'Add 1 to 10 job-specific interview questions.' };
    if (value.length < MIN_TEMPLATE_QUESTIONS || value.length > MAX_TEMPLATE_QUESTIONS) {
        return { items: null, error: `An AI interview needs ${MIN_TEMPLATE_QUESTIONS} to ${MAX_TEMPLATE_QUESTIONS} questions.` };
    }

    const items = [];
    for (const raw of value) {
        if (!raw || typeof raw !== 'object') return { items: null, error: 'Every interview question must be valid.' };
        const questionText = typeof raw.questionText === 'string' ? raw.questionText.trim() : '';
        const suppliedModelAnswer = typeof raw.modelAnswer === 'string' ? raw.modelAnswer.trim() : '';
        if (suppliedModelAnswer && isGradingInstruction(suppliedModelAnswer)) return { items: null, error: 'A supplied private reference must be a concrete example answer, not grading instructions.' };
        const category = typeof raw.category === 'string' && raw.category.trim()
            ? raw.category.trim().slice(0, 100)
            : String(jobTitle || 'Role-specific').trim().slice(0, 100);
        const difficulty = typeof raw.difficulty === 'string' ? raw.difficulty.toUpperCase() : 'MEDIUM';
        const timeLimitSecs = Number(raw.timeLimitSecs);

        if (questionText.length < 12 || questionText.length > 1500) {
            return { items: null, error: 'Each interview question must be between 12 and 1,500 characters.' };
        }
        if (!['EASY', 'MEDIUM', 'HARD'].includes(difficulty)) {
            return { items: null, error: 'Question difficulty must be EASY, MEDIUM, or HARD.' };
        }
        if (!Number.isInteger(timeLimitSecs) || timeLimitSecs < QUESTION_TIME_MIN_SECS || timeLimitSecs > QUESTION_TIME_MAX_SECS) {
            return { items: null, error: `Question time limits must be whole numbers from ${QUESTION_TIME_MIN_SECS} to ${QUESTION_TIME_MAX_SECS} seconds.` };
        }
        const modelAnswer = suppliedModelAnswer || automaticReferenceAnswer(questionText, jobTitle);
        if (modelAnswer.length > 6000) return { items: null, error: 'The private scoring reference is too long.' };
        items.push({ questionText, modelAnswer, category, difficulty, timeLimitSecs });
    }

    const uniqueQuestions = new Set(items.map((item) => item.questionText.toLocaleLowerCase()));
    if (uniqueQuestions.size !== items.length) return { items: null, error: 'Interview questions must not be duplicated.' };
    return { items, error: null };
};

const saveInterviewTemplate = async (client, jobId, template) => {
    await client.query('DELETE FROM job_questions WHERE job_id=$1', [jobId]);
    for (let position = 0; position < template.length; position += 1) {
        const question = template[position];
        const { rows } = await client.query(
            `INSERT INTO questions (question_text, model_answer, category, difficulty, time_limit_secs)
             VALUES ($1,$2,$3,$4,$5) RETURNING question_id`,
            [question.questionText, question.modelAnswer, question.category, question.difficulty, question.timeLimitSecs],
        );
        await client.query(
            'INSERT INTO job_questions (job_id, question_id, position) VALUES ($1,$2,$3)',
            [jobId, rows[0].question_id, position],
        );
    }
};

const isValidDeadline = (value) => {
    if (value === null || value === undefined || value === '') return true;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const isPastDeadline = (value) => value && new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`) < new Date(new Date().setHours(0, 0, 0, 0));

const validateJob = (job) => {
    if (typeof job.title !== 'string' || job.title.trim().length < 3 || job.title.trim().length > 160) return 'Job title must be between 3 and 160 characters.';
    if (typeof job.description !== 'string' || job.description.trim().length < 3 || job.description.trim().length > 20000) return 'Job description must be between 3 and 20,000 characters.';
    if (typeof job.location !== 'string' || job.location.trim().length < 2 || job.location.trim().length > 160) return 'Location must be between 2 and 160 characters.';
    if (!JOB_TYPES.has(job.type)) return `Job type must be one of: ${[...JOB_TYPES].join(', ')}.`;
    if (!Number.isFinite(Number(job.salaryMin)) || !Number.isFinite(Number(job.salaryMax)) || Number(job.salaryMin) < 0 || Number(job.salaryMax) < 0) return 'Salary values must be valid non-negative numbers.';
    if (Number(job.salaryMin) > Number(job.salaryMax)) return 'Salary minimum cannot exceed salary maximum.';
    if (!isValidDeadline(job.deadline) || isPastDeadline(job.deadline)) return 'Deadline must be today or a future date.';
    if (!Array.isArray(job.skills) || job.skills.length > 25) return 'Provide no more than 25 skills.';
    if (!Array.isArray(job.requirements) || job.requirements.length > 30) return 'Provide no more than 30 requirements.';
    if (typeof job.aiEnabled !== 'boolean') return 'aiEnabled must be true or false.';
    if (!JOB_STATUSES.has(job.status)) return `status must be one of: ${[...JOB_STATUSES].join(', ')}.`;
    const weights = [job.nlpWeight, job.emotionWeight, job.voiceWeight].map(Number);
    if (weights.some((weight) => !Number.isFinite(weight) || weight < 0 || weight > 100)) return 'AI weights must be numbers from 0 to 100.';
    if (job.aiEnabled && Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 100) > 0.0001) return 'AI weights must total exactly 100.';
    return null;
};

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
    applicantsCount: parseInt(r.applicants_count || 0, 10),
    questionsCount: parseInt(r.questions_count || 0, 10),
    nlpWeight: 100,
    emotionWeight: 0,
    voiceWeight: 0,
    // Null for anonymous visitors and for HR; set only when the viewer is a
    // candidate, so the job page can offer "View interview" instead of a second
    // Apply button that would just no-op against the ON CONFLICT clause.
    hasApplied: r.has_applied === undefined ? null : Boolean(r.has_applied),
    myInterviewId: r.my_interview_id ?? null,
});

/**
 * How many questions this job's interview will contain, for display before the
 * candidate applies. The questions themselves are drawn at apply time, so the
 * honest figure is the batch size capped by what the active question bank holds
 * — not a count of `interview_questions` rows, which is 0 until someone applies.
 */
const QUESTIONS_COUNT_SQL = `
  (SELECT COUNT(*)::int
     FROM job_questions jq
     JOIN questions q ON q.question_id=jq.question_id
    WHERE jq.job_id=j.job_id AND q.is_active=TRUE) AS questions_count`;

/** Correlated lookup of the requesting candidate's own application, if any. */
const viewerApplicationSQL = (paramIdx) => `
  (SELECT TRUE FROM applications av
    WHERE av.job_id = j.job_id AND av.candidate_id = $${paramIdx}) AS has_applied,
  (SELECT iv.interview_id FROM interviews iv
    JOIN applications approved_application ON approved_application.application_id = iv.application_id
    WHERE iv.job_id = j.job_id AND iv.candidate_id = $${paramIdx}
      AND approved_application.interview_approved_at IS NOT NULL
    ORDER BY iv.created_at DESC LIMIT 1) AS my_interview_id`;

// GET /api/jobs — public listing with filters
router.get('/', optionalAuth, async (req, res) => {
    const { search, type, aiEnabled } = req.query;
    const pagination = parsePagination(req.query.page, req.query.pageSize, 10);
    if (!pagination) return res.status(400).json({ detail: `page must be positive and pageSize must be between 1 and ${MAX_PAGE_SIZE}.` });

    const conditions = ["j.status = 'active'", '(j.deadline IS NULL OR j.deadline >= CURRENT_DATE)'];
    const params = [];
    let idx = 1;

    if (search) {
        conditions.push(`(j.title ILIKE $${idx} OR j.description ILIKE $${idx} OR j.location ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }
    if (type) {
        if (!JOB_TYPES.has(type)) return res.status(400).json({ detail: `type must be one of: ${[...JOB_TYPES].join(', ')}.` });
        conditions.push(`j.type = $${idx}`);
        params.push(type);
        idx++;
    }
    if (aiEnabled !== undefined) {
        if (aiEnabled !== 'true' && aiEnabled !== 'false') return res.status(400).json({ detail: 'aiEnabled must be true or false.' });
        conditions.push(`j.ai_enabled = $${idx}`);
        params.push(aiEnabled === 'true');
        idx++;
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    // Only candidates have an application to look up; for anyone else the two
    // viewer columns are omitted entirely rather than bound to a dummy value.
    const viewerId = req.user?.role === 'candidate' ? req.user.userId : null;
    let viewerSelect = '';
    if (viewerId) {
        params.push(viewerId);
        viewerSelect = ',' + viewerApplicationSQL(idx);
        idx++;
    }

    try {
        const { rows } = await pool.query(
            `SELECT j.*,
              COALESCE(co.name,'RecruitaX Corp') AS company_name,
              COUNT(DISTINCT a.application_id) AS applicants_count,
              ${QUESTIONS_COUNT_SQL}
              ${viewerSelect}
       FROM jobs j
       LEFT JOIN companies co ON co.company_id = j.company_id
       LEFT JOIN applications a ON a.job_id = j.job_id
       ${where}
       GROUP BY j.job_id, co.name
       ORDER BY j.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, pagination.pageSize, pagination.offset]
        );

        const { rows: countRows } = await pool.query(
            `SELECT COUNT(*) FROM jobs j ${where}`,
            params.slice(0, viewerId ? params.length - 1 : params.length)
        );

        return res.json({
            data: rows.map(mapJob),
            total: parseInt(countRows[0].count, 10),
            page: pagination.page,
            pageSize: pagination.pageSize,
        });
    } catch (err) {
        console.error('[GET /api/jobs]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch jobs.' });
    }
});

// GET /api/jobs/my-applications — candidate's own applications
router.get('/my-applications', requireAuth, requireRole('candidate'), async (req, res) => {
    const { page = 1, size = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(size);

    try {
        const { rows } = await pool.query(
            `SELECT a.application_id AS id,
              a.job_id,
              j.title AS job_title,
              COALESCE(co.name,'RecruitaX Corp') AS company,
              j.location, j.type,
              a.status,
              a.applied_at,
              a.updated_at,
              iv.interview_id,
              iv.status AS interview_status,
              s.final_score AS score,
              s.confidence_label,
              COUNT(*) OVER() ::int AS total_count
       FROM applications a
       JOIN jobs j ON j.job_id = a.job_id
       LEFT JOIN companies co ON co.company_id = j.company_id
       LEFT JOIN interviews iv ON iv.application_id = a.application_id
          AND a.interview_approved_at IS NOT NULL
       LEFT JOIN scores s ON s.interview_id = iv.interview_id
       WHERE a.candidate_id = $1
       ORDER BY a.applied_at DESC
       LIMIT $2 OFFSET $3`,
            [req.user.userId, parseInt(size), offset]
        );

        return res.json({
            items: rows.map((r) => ({
                id: r.id,
                job_id: r.job_id,
                job_title: r.job_title,
                company: r.company,
                location: r.location,
                type: r.type,
                status: r.status,
                applied_at: r.applied_at,
                updated_at: r.updated_at,
                interview_id: r.interview_id ?? null,
                interview_status: r.interview_status ?? null,
                // null means "not scored yet", which the UI renders as a dash
                // rather than as a zero the candidate would read as a bad result.
                score: r.score === null ? null : Number.parseFloat(r.score),
                confidence_label: r.confidence_label ?? null,
            })),
            total: rows[0]?.total_count ?? 0,
            page: parseInt(page),
            size: parseInt(size),
        });
    } catch (err) {
        console.error('[GET /api/jobs/my-applications]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch applications.' });
    }
});

// GET /api/jobs/:id — job detail
// Generates an editable HR-only draft. Reference answers are never returned to
// candidates, and this route never scores or decides anything about an applicant.
router.post('/interview-template/suggest', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (title.length < 3 || title.length > 160) {
        return res.status(400).json({ detail: 'Enter a job title between 3 and 160 characters before generating questions.' });
    }

    try {
        const result = await generateInterviewTemplate({
            title,
            description: typeof req.body?.description === 'string' ? req.body.description : '',
            skills: normaliseList(req.body?.skills) || [],
            requirements: normaliseList(req.body?.requirements) || [],
        });
        return res.json(result);
    } catch (err) {
        console.error('[POST /api/jobs/interview-template/suggest]', err.message);
        return res.status(500).json({ detail: 'Could not prepare an interview question draft.' });
    }
});

router.get('/:id', optionalAuth, async (req, res) => {
    const viewerId = req.user?.role === 'candidate' ? req.user.userId : null;
    const params = [req.params.id];
    let viewerSelect = '';
    if (viewerId) {
        params.push(viewerId);
        viewerSelect = ',' + viewerApplicationSQL(2);
    }

    try {
        const { rows } = await pool.query(
            `SELECT j.*,
              COALESCE(co.name,'RecruitaX Corp') AS company_name,
              COUNT(DISTINCT a.application_id) AS applicants_count,
              ${QUESTIONS_COUNT_SQL}
              ${viewerSelect}
       FROM jobs j
       LEFT JOIN companies co ON co.company_id = j.company_id
       LEFT JOIN applications a ON a.job_id = j.job_id
       WHERE j.job_id = $1
       GROUP BY j.job_id, co.name`,
            params
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });
        const job = rows[0];
        const ownerCanView = req.user?.role === 'admin'
            || (req.user?.role === 'hr_manager' && job.hr_id === req.user.userId);
        const isPubliclyVisible = job.status === 'active' && !isPastDeadline(job.deadline);
        if (!isPubliclyVisible && !ownerCanView) return res.status(404).json({ detail: 'Job not found.' });
        const mapped = mapJob(job);
        // Only the owner/admin receives reference answers for editing. Public and
        // candidate responses never expose the rubric before the interview.
        if (ownerCanView) {
            const { rows: templateRows } = await pool.query(
                `SELECT q.question_text, q.model_answer, q.category, q.difficulty, q.time_limit_secs
                   FROM job_questions jq
                   JOIN questions q ON q.question_id=jq.question_id
                  WHERE jq.job_id=$1
                  ORDER BY jq.position ASC`,
                [job.job_id],
            );
            mapped.interviewQuestions = templateRows.map((question) => ({
                questionText: question.question_text,
                modelAnswer: question.model_answer,
                category: question.category,
                difficulty: question.difficulty,
                timeLimitSecs: Number(question.time_limit_secs),
            }));
        }
        return res.json(mapped);
    } catch (err) {
        console.error('[GET /api/jobs/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch job.' });
    }
});

// POST /api/jobs — HR creates a job
router.post('/', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const {
        title, description, requirements = [], location, type = 'Full-time',
        salaryMin = 0, salaryMax = 0, skills = [], deadline, aiEnabled = true,
        nlpWeight = 50, emotionWeight = 25, voiceWeight = 25, interviewQuestions,
    } = req.body;

    const payload = {
        title: typeof title === 'string' ? title.trim() : title,
        description: typeof description === 'string' ? description.trim() : description,
        location: typeof location === 'string' ? location.trim() : location,
        type,
        salaryMin,
        salaryMax,
        skills: normaliseList(skills),
        requirements: normaliseList(requirements),
        deadline: deadline || null,
        aiEnabled,
        nlpWeight: 100,
        emotionWeight: 0,
        voiceWeight: 0,
        status: 'active',
    };
    const validationError = validateJob(payload);
    if (validationError) return res.status(400).json({ detail: validationError });
    let templateResult = payload.aiEnabled
        ? normaliseInterviewTemplate(interviewQuestions, payload.title)
        : { items: [], error: null };
    if (payload.aiEnabled && templateResult.error) {
        if (interviewQuestions !== undefined && !(Array.isArray(interviewQuestions) && interviewQuestions.length === 0)) {
            return res.status(400).json({ detail: templateResult.error });
        }
        try {
            const generated = await generateInterviewTemplate(payload);
            templateResult = normaliseInterviewTemplate(generated.questions, payload.title);
        } catch {
            return res.status(503).json({ detail: 'Could not generate interview questions. Retry or add your own questions and reference answers.' });
        }
    }
    if (templateResult.error) return res.status(500).json({ detail: 'Could not prepare job-specific interview questions. Please try again.' });

    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO jobs
         (hr_id, company_id, title, description, requirements, location, type,
          salary_min, salary_max, skills, deadline, ai_enabled,
          nlp_weight, emotion_weight, voice_weight)
       VALUES (
         $1,
         (SELECT company_id FROM companies
           WHERE name='RecruitaX Corp' AND status='approved'
           ORDER BY created_at ASC LIMIT 1),
         $2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14
       )
       RETURNING *`,
            [
                req.user.userId, payload.title, payload.description, JSON.stringify(payload.requirements),
                payload.location, payload.type, payload.salaryMin, payload.salaryMax, JSON.stringify(payload.skills),
                payload.deadline, payload.aiEnabled, payload.nlpWeight, payload.emotionWeight, payload.voiceWeight,
            ]
        );
        if (payload.aiEnabled) await saveInterviewTemplate(client, rows[0].job_id, templateResult.items);
        await client.query('COMMIT');
        return res.status(201).json(mapJob({ ...rows[0], applicants_count: 0, questions_count: templateResult.items.length }));
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('[POST /api/jobs]', err.message);
        return res.status(500).json({ detail: 'Failed to create job.' });
    } finally {
        client?.release();
    }
});

// PUT /api/jobs/:id — HR updates a job
router.put('/:id', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const { id } = req.params;
    const {
        title, description, requirements, location, type, salaryMin, salaryMax,
        skills, deadline, aiEnabled, nlpWeight, emotionWeight, voiceWeight, status, interviewQuestions,
    } = req.body;

    try {
        // Verify ownership (admin can edit any)
        const existing = await pool.query('SELECT * FROM jobs WHERE job_id = $1', [id]);
        if (existing.rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });
        if (req.user.role !== 'admin' && existing.rows[0].hr_id !== req.user.userId) {
            return res.status(403).json({ detail: 'Not authorised to edit this job.' });
        }

        const j = existing.rows[0];

        const payload = {
            title: title === undefined ? j.title : (typeof title === 'string' ? title.trim() : title),
            description: description === undefined ? j.description : (typeof description === 'string' ? description.trim() : description),
            location: location === undefined ? j.location : (typeof location === 'string' ? location.trim() : location),
            type: type === undefined ? j.type : type,
            salaryMin: salaryMin === undefined ? j.salary_min : salaryMin,
            salaryMax: salaryMax === undefined ? j.salary_max : salaryMax,
            skills: skills === undefined ? j.skills : normaliseList(skills),
            requirements: requirements === undefined ? j.requirements : normaliseList(requirements),
            deadline: deadline === undefined ? j.deadline : (deadline || null),
            aiEnabled: aiEnabled === undefined ? j.ai_enabled : aiEnabled,
            nlpWeight: 100,
            emotionWeight: 0,
            voiceWeight: 0,
            status: status === undefined ? j.status : status,
        };
        const validationError = validateJob(payload);
        if (validationError) return res.status(400).json({ detail: validationError });
        let templateResult = !payload.aiEnabled
            ? { items: [], error: null }
            : (interviewQuestions === undefined && j.ai_enabled
                ? { items: null, error: null }
                : normaliseInterviewTemplate(interviewQuestions, payload.title));
        if (payload.aiEnabled && templateResult.error) {
            if (interviewQuestions !== undefined && !(Array.isArray(interviewQuestions) && interviewQuestions.length === 0)) {
                return res.status(400).json({ detail: templateResult.error });
            }
            const generated = await generateInterviewTemplate(payload);
            templateResult = normaliseInterviewTemplate(generated.questions, payload.title);
        }
        if (templateResult.error) return res.status(500).json({ detail: 'Could not prepare job-specific interview questions. Please try again.' });

        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const { rows } = await client.query(
            `UPDATE jobs SET
         title = $1, description = $2, requirements = $3,
         location = $4, type = $5, salary_min = $6, salary_max = $7,
         skills = $8, deadline = $9, ai_enabled = $10,
         nlp_weight = $11, emotion_weight = $12, voice_weight = $13,
         status = $14
       WHERE job_id = $15 RETURNING *`,
            [
                payload.title, payload.description, JSON.stringify(payload.requirements),
                payload.location, payload.type, payload.salaryMin, payload.salaryMax,
                JSON.stringify(payload.skills), payload.deadline, payload.aiEnabled,
                payload.nlpWeight, payload.emotionWeight, payload.voiceWeight, payload.status, id,
            ]
            );
            let questionsCount;
            if (templateResult.items !== null) {
                await saveInterviewTemplate(client, id, templateResult.items);
                questionsCount = templateResult.items.length;
            } else {
                const { rows: countRows } = await client.query(
                    `SELECT COUNT(*)::int AS count
                       FROM job_questions jq
                       JOIN questions q ON q.question_id=jq.question_id
                      WHERE jq.job_id=$1 AND q.is_active=TRUE`,
                    [id],
                );
                questionsCount = countRows[0].count;
            }
            await client.query('COMMIT');
            return res.json(mapJob({
                ...rows[0],
                applicants_count: 0,
                questions_count: questionsCount,
            }));
        } catch (err) {
            await client.query('ROLLBACK').catch(() => {});
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error('[PUT /api/jobs/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to update job.' });
    }
});

// DELETE /api/jobs/:id — soft-delete (close job)
router.delete('/:id', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    try {
        const existing = await pool.query('SELECT hr_id FROM jobs WHERE job_id = $1', [req.params.id]);
        if (existing.rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });
        if (req.user.role !== 'admin' && existing.rows[0].hr_id !== req.user.userId) {
            return res.status(403).json({ detail: 'Not authorised to delete this job.' });
        }
        await pool.query("UPDATE jobs SET status = 'closed' WHERE job_id = $1", [req.params.id]);
        return res.json({ message: 'Job closed successfully.' });
    } catch (err) {
        console.error('[DELETE /api/jobs/:id]', err.message);
        return res.status(500).json({ detail: 'Failed to delete job.' });
    }
});

// PATCH /api/jobs/:id/status — Publish / Draft / Close a job
router.patch('/:id/status', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const { status } = req.body;
    const ALLOWED = ['active', 'draft', 'closed'];

    if (!status || !ALLOWED.includes(status)) {
        return res.status(400).json({ detail: `status must be one of: ${ALLOWED.join(', ')}.` });
    }

    try {
        const existing = await pool.query('SELECT hr_id FROM jobs WHERE job_id = $1', [req.params.id]);
        if (existing.rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });
        if (req.user.role !== 'admin' && existing.rows[0].hr_id !== req.user.userId) {
            return res.status(403).json({ detail: 'Not authorised to update this job.' });
        }

        const { rows } = await pool.query(
            'UPDATE jobs SET status = $1 WHERE job_id = $2 RETURNING job_id, status',
            [status, req.params.id]
        );
        return res.json({ id: rows[0].job_id, status: rows[0].status });
    } catch (err) {
        console.error('[PATCH /api/jobs/:id/status]', err.message);
        return res.status(500).json({ detail: 'Failed to update job status.' });
    }
});



// POST /api/jobs/:id/apply — candidate applies
router.post('/:id/apply', requireAuth, requireRole('candidate'), async (req, res) => {
    const jobId = req.params.id;
    const candidateId = req.user.userId;
    let client;

    try {
        client = await pool.connect();
        await client.query('BEGIN');
        // Serialise attempts for this job/candidate pair. This protects against two
        // rapid clicks or retries creating duplicate interview sessions.
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${jobId}:${candidateId}`]);

        const job = await client.query(
            "SELECT * FROM jobs WHERE job_id = $1 AND status = 'active' AND (deadline IS NULL OR deadline >= CURRENT_DATE) FOR UPDATE",
            [jobId],
        );
        if (job.rows.length === 0) {
            const error = new Error('Job not found or not active.');
            error.status = 404;
            throw error;
        }

        const resume = await client.query(
            'SELECT resume_url FROM candidate_profiles WHERE user_id=$1 FOR UPDATE',
            [candidateId],
        );
        if (!resume.rows[0]?.resume_url) {
            const error = new Error('Upload your CV in My Profile before applying for a job.');
            error.status = 409;
            throw error;
        }

        // Applying twice is harmless but must not look like a fresh submission —
        // the response says so, and the UI links to the existing interview.
        const prior = await client.query(
            'SELECT * FROM applications WHERE job_id=$1 AND candidate_id=$2 FOR UPDATE',
            [jobId, candidateId]
        );
        const alreadyApplied = prior.rows.length > 0;

        const application = alreadyApplied
            ? prior.rows[0]
            : (await client.query(
                'INSERT INTO applications (job_id, candidate_id) VALUES ($1, $2) RETURNING *',
                [jobId, candidateId],
            )).rows[0];
        await client.query('COMMIT');

        return res.status(alreadyApplied ? 200 : 201).json({
            message: alreadyApplied
                ? 'You have already applied to this job.'
                : 'Application submitted. The recruiter will review your CV before inviting you to interview.',
            already_applied: alreadyApplied,
            application_id: application.application_id,
            interview_id: null,
        });
    } catch (err) {
        console.error('[POST /api/jobs/:id/apply]', err.message);
        if (client) await client.query('ROLLBACK').catch(() => {});
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Application failed.' });
    } finally {
        client?.release();
    }
});

// GET /api/jobs/:id/leaderboard — delegate to /api/scores/jobs/:id/leaderboard logic
router.get('/:id/leaderboard', requireAuth, requireRole('hr_manager', 'admin'), async (req, res) => {
    const pagination = parsePagination(req.query.page, req.query.pageSize, 20);
    if (!pagination) return res.status(400).json({ detail: `page must be positive and pageSize must be between 1 and ${MAX_PAGE_SIZE}.` });
    try {
        const ownerParams = req.user.role === 'admin' ? [req.params.id] : [req.params.id, req.user.userId];
        const ownerWhere = req.user.role === 'admin' ? 'job_id = $1' : 'job_id = $1 AND hr_id = $2';
        const ownership = await pool.query(`SELECT job_id FROM jobs WHERE ${ownerWhere}`, ownerParams);
        if (ownership.rows.length === 0) return res.status(404).json({ detail: 'Job not found.' });

        const { rows } = await pool.query(
            `SELECT s.rank, s.candidate_id, u.name AS candidate_name,
              s.final_score, s.nlp_score, s.emotion_score, s.voice_score, s.is_shortlisted
       FROM scores s
       JOIN users u ON u.user_id = s.candidate_id
       WHERE s.job_id = $1
       ORDER BY s.final_score DESC
       LIMIT $2 OFFSET $3`,
             [req.params.id, pagination.pageSize, pagination.offset]
        );
        const { rows: cnt } = await pool.query('SELECT COUNT(*) FROM scores WHERE job_id=$1', [req.params.id]);
        return res.json({ items: rows, total: parseInt(cnt[0].count), page: pagination.page, size: pagination.pageSize });
    } catch (err) {
        console.error('[GET /api/jobs/:id/leaderboard]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch leaderboard.' });
    }
});

// NOTE: a second `GET /hr/jobs` handler used to live here. This router is mounted
// at /api/jobs, so it answered on /api/jobs/hr/jobs — an address nothing calls —
// while the real /api/hr/jobs is served by routes/hrJobs.js. It has been removed
// rather than left as a divergent copy of the same query.

export default router;
