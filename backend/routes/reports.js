// Role-scoped PDF/CSV exports. Layout code is shared by every export entry point.
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { renderInterviewPDF, renderSummaryPDF, statusLabel } from '../utils/reportPdf.js';

const router = Router();
const guard = [requireAuth, requireRole('hr_manager', 'admin')];
const TITLES = { candidates: 'Candidate report', interviews: 'Interview analytics', shortlisted: 'HR shortlist', full: 'Complete recruitment report' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status, message) => Object.assign(new Error(message), { status });

export const validateReportFilters = (payload = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw fail(400, 'Invalid report filters.');
    const type = payload.type || 'candidates';
    if (!Object.hasOwn(TITLES, type)) throw fail(400, 'Unknown report type.');
    if (payload.job_id && !UUID.test(payload.job_id)) throw fail(400, 'Invalid job ID.');
    if (payload.candidate_ids !== undefined && (!Array.isArray(payload.candidate_ids)
        || payload.candidate_ids.length > 500 || payload.candidate_ids.some(id => !UUID.test(id)))) {
        throw fail(400, 'candidate_ids must be a list of valid candidate IDs (maximum 500).');
    }
    for (const field of ['from', 'to']) {
        const value = payload[field];
        if (!value) continue;
        const date = new Date(value);
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)
            || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
            throw fail(400, 'Dates must be valid YYYY-MM-DD values.');
        }
    }
    if (payload.from && payload.to && payload.from > payload.to) throw fail(400, 'Start date must not be after end date.');
    let timeZone = payload.timeZone ?? 'UTC';
    if (typeof timeZone !== 'string' || timeZone.length > 100 || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)*$/.test(timeZone)) throw fail(400, 'Invalid report time zone.');
    try { timeZone = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone; }
    catch { throw fail(400, 'Invalid report time zone.'); }
    return { ...payload, type, timeZone };
};

export const fetchReportData = async (payload, user, db = pool) => {
    const filters = validateReportFilters(payload);
    const args = [];
    const conditions = [];
    const bind = value => { args.push(value); return '$' + args.length; };
    if (user.role !== 'admin' && user.role !== 'hr_manager') throw fail(403, 'HR access is required.');
    if (user.role === 'hr_manager') conditions.push('j.hr_id=' + bind(user.userId));
    let jobTitle = null;
    if (filters.job_id) {
        const { rows } = await db.query(
            'SELECT title FROM jobs WHERE job_id=$1 AND ($2::uuid IS NULL OR hr_id=$2)',
            [filters.job_id, user.role === 'admin' ? null : user.userId],
        );
        if (!rows.length) throw fail(404, 'Job not found for your account.');
        jobTitle = rows[0].title;
        conditions.push('j.job_id=' + bind(filters.job_id));
    }
    if (filters.candidate_ids?.length) conditions.push('a.candidate_id=ANY(' + bind(filters.candidate_ids) + '::uuid[])');
    if (filters.type === 'shortlisted') conditions.push("a.status='shortlisted'");
    if (filters.type === 'interviews') conditions.push('iv.interview_id IS NOT NULL');
    const dateColumn = filters.type === 'interviews' ? 'COALESCE(iv.completed_at,iv.scheduled_at,iv.created_at)' : 'a.applied_at';
    const zone = (filters.from || filters.to) ? bind(filters.timeZone) : null;
    if (filters.from) conditions.push(dateColumn + ' >= (' + bind(filters.from) + '::date::timestamp AT TIME ZONE ' + zone + ')');
    if (filters.to) conditions.push(dateColumn + ' < ((' + bind(filters.to) + "::date + INTERVAL '1 day') AT TIME ZONE " + zone + ')');
    const { rows } = await db.query(
        `SELECT a.application_id, a.candidate_id, a.status AS application_status, a.applied_at,
                a.reviewed_at, a.decision_reason, reviewer.name AS reviewer_name,
                u.name AS candidate_name, u.email, j.job_id, j.title AS job_title,
                iv.interview_id, iv.status AS interview_status, iv.completed_at,
                COALESCE(aj.status, CASE WHEN s.score_id IS NOT NULL THEN 'completed' END) AS analysis_status,
                s.rank, s.final_score, s.nlp_score, s.emotion_score, s.voice_score,
                s.confidence_label, s.confidence_score, s.confident_pct, s.not_confident_pct,
                s.wpm, s.clarity_score, s.fluency_score, s.grammar_score,
                s.completeness_score, s.similarity_score, s.generated_at, s.ai_summary, s.explainability
           FROM applications a JOIN users u ON u.user_id=a.candidate_id
           JOIN jobs j ON j.job_id=a.job_id
           LEFT JOIN users reviewer ON reviewer.user_id=a.reviewed_by
           LEFT JOIN LATERAL (SELECT * FROM interviews
                WHERE application_id=a.application_id AND status <> 'cancelled'
                ORDER BY created_at DESC LIMIT 1) iv ON TRUE
           LEFT JOIN scores s ON s.interview_id=iv.interview_id
           LEFT JOIN analysis_jobs aj ON aj.interview_id=iv.interview_id
           ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
           ORDER BY j.title, j.job_id, s.final_score DESC NULLS LAST, u.name, a.application_id`,
        args,
    );
    // Never turn unavailable modalities into measured zeros in an export.
    for (const row of rows) {
        for (const modality of row.explainability?.modalities || []) {
            if (modality.available === false && ['nlp', 'emotion', 'voice'].includes(modality.modality)) row[modality.modality + '_score'] = null;
        }
    }
    return { rows, meta: { ...filters, title: TITLES[filters.type], jobTitle, role: user.role } };
};

export const generateCSV = (rows) => {
    const columns = [
        ['Candidate', 'candidate_name'], ['Email', 'email'], ['Job role', 'job_title'], ['Job ID', 'job_id'],
        ['Application ID', 'application_id'], ['Application status', row => statusLabel(row.application_status)],
        ['Applied at', 'applied_at'], ['Interview status', row => statusLabel(row.interview_status)],
        ['Analysis status', row => statusLabel(row.analysis_status)], ['Interview completed', 'completed_at'],
        ['Rank within job', 'rank'], ['Overall AI score', 'final_score'], ['Answer content score', 'nlp_score'],
        ['Speaking pace', 'wpm'], ['Clarity', 'clarity_score'], ['Fluency', 'fluency_score'],
        ['Grammar', 'grammar_score'], ['Completeness', 'completeness_score'], ['Relevance', 'similarity_score'],
        ['Reviewed by', 'reviewer_name'], ['Decision recorded', 'reviewed_at'], ['Decision notes', 'decision_reason'],
        ['Score generated', 'generated_at'],
    ];
    const escape = value => {
        let text = value instanceof Date ? value.toISOString() : String(value ?? '');
        if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
        return '"' + text.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + [columns.map(([label]) => label),
        ...rows.map(row => columns.map(([, key]) => typeof key === 'function' ? key(row) : row[key]))]
        .map(row => row.map(escape).join(',')).join('\r\n');
};

for (const format of ['pdf', 'csv']) {
    router.post('/export/' + format, ...guard, async (req, res) => {
        try {
            const { rows, meta } = await fetchReportData(req.body, req.user);
            const content = format === 'pdf' ? await renderSummaryPDF(rows, meta) : generateCSV(rows);
            // The React client receives the bytes and starts a Blob download with
            // its own safe filename. Do not send attachment/PDF MIME headers:
            // download-manager extensions may hijack this XHR as a second direct
            // download and abort the browser request.
            res.setHeader('Content-Type', 'application/vnd.recruitax.report');
            res.setHeader('Cache-Control', 'private, no-store');
            res.setHeader('X-Report-Row-Count', String(rows.length));
            return res.end(content);
        } catch (error) {
            console.error('[reports/export]', error.message);
            return res.status(error.status || 500).json({ detail: error.status ? error.message : 'Could not generate the report.' });
        }
    });
}

router.get('/interview/:id/pdf', requireAuth, async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ detail: 'Invalid interview ID.' });
    try {
        const { rows } = await pool.query(
            `SELECT iv.interview_id, iv.candidate_id, iv.completed_at, iv.status, j.hr_id, j.title AS job_title,
                    COALESCE(co.name,'RecruitaX Corp') AS company, u.name AS candidate_name, u.email,
                    a.status AS application_status, a.reviewed_at, a.decision_reason, reviewer.name AS reviewer_name,
                    aj.status AS analysis_status, aj.error AS analysis_error,
                    s.final_score, s.nlp_score, s.emotion_score, s.voice_score, s.rank,
                    s.confidence_score, s.confidence_label, s.confident_pct, s.not_confident_pct,
                    s.wpm, s.clarity_score, s.fluency_score, s.grammar_score,
                    s.completeness_score, s.similarity_score, s.ai_summary, s.explainability
               FROM interviews iv JOIN jobs j ON j.job_id=iv.job_id
               JOIN applications a ON a.application_id=iv.application_id
               JOIN users u ON u.user_id=iv.candidate_id
               LEFT JOIN users reviewer ON reviewer.user_id=a.reviewed_by
               LEFT JOIN companies co ON co.company_id=j.company_id
               LEFT JOIN analysis_jobs aj ON aj.interview_id=iv.interview_id
               LEFT JOIN scores s ON s.interview_id=iv.interview_id
              WHERE iv.interview_id=$1`, [req.params.id],
        );
        const row = rows[0];
        if (!row) return res.status(404).json({ detail: 'Interview not found.' });
        const allowed = req.user.role === 'admin' || (req.user.role === 'candidate' && row.candidate_id === req.user.userId)
            || (req.user.role === 'hr_manager' && row.hr_id === req.user.userId);
        if (!allowed) return res.status(403).json({ detail: 'You do not have access to this report.' });
        if (row.status !== 'completed') return res.status(409).json({ detail: 'The interview must be completed before downloading feedback.' });
        const { rows: answers } = await pool.query(
            `SELECT q.question_text, q.model_answer, iq.position,
                    r.question_score, r.nlp_score, r.emotion_score, r.voice_score, r.transcript,
                    r.duration_secs, r.analysis_status, r.analysis_error, r.prosody
               FROM interview_questions iq JOIN questions q ON q.question_id=iq.question_id
               LEFT JOIN responses r ON r.interview_id=iq.interview_id AND r.question_id=iq.question_id
              WHERE iq.interview_id=$1 ORDER BY iq.position`, [req.params.id],
        );
        const buffer = await renderInterviewPDF(row, answers, req.user.role);
        const name = String(row.candidate_name || 'candidate').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
        // The authenticated UI owns the actual browser download. A generic API
        // MIME prevents duplicate interception by download-manager extensions.
        res.setHeader('Content-Type', 'application/vnd.recruitax.report');
        res.setHeader('Cache-Control', 'private, no-store');
        return res.end(buffer);
    } catch (error) {
        console.error('[reports/interview]', error.message);
        return res.status(500).json({ detail: 'Could not generate the interview report.' });
    }
});
export default router;
