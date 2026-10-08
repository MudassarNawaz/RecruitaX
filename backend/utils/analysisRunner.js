// backend/utils/analysisRunner.js — the real AI analysis pipeline.
//
// Replaces the fabricated scoring path. For one completed interview it walks the
// candidate's recorded answers in question order, sends each to the Python AI
// service, writes the per-answer result, then aggregates across answers into the
// `scores` row using the job's configured weights.
//
// Runs detached from the HTTP request (POST /complete returns 202) because CPU
// inference takes 30-90 s per answer. Progress is broadcast over the existing
// WebSocket so the candidate's processing screen reflects real work, and mirrored
// into `analysis_jobs` so a reload — or a dropped socket — still sees the truth.
import pool from '../db/pool.js';
import { analyzeResponse, assertAnalysisReady } from './analysisClient.js';
import { getAnalysisSettings } from './analysisSettings.js';
import { broadcastNotification } from './websocket.js';
import { recalcRanks } from './ranking.js';
import { markAwaitingReview } from './applicationDecisions.js';
import { generateSummary, buildTemplateSummary } from './aiService.js';

/** The steps the candidate's processing screen draws, in order. */
export const ANALYSIS_STEPS = ['NLP Analysis', 'Final Scoring'];

const DEFAULT_WEIGHTS = { nlp: 100, emotion: 0, voice: 0 };

// Interviews already running are skipped rather than analysed twice — a double
// click on "complete", or a retry arriving before the first run finished, would
// otherwise have two loops writing the same rows.
const inFlight = new Set();

// ── small numeric helpers ────────────────────────────────────────────────────

const num = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
};

const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);
const round2 = (value) => (value === null ? null : Math.round(value * 100) / 100);
const clamp100 = (value) => (value === null ? null : Math.max(0, Math.min(100, value)));

/** Mean of the values that exist; null when none do (never silently zero). */
const meanOf = (values) => {
    const present = values.map(num).filter((v) => v !== null);
    if (present.length === 0) return null;
    return present.reduce((sum, v) => sum + v, 0) / present.length;
};

/** Pluck a nested path, tolerating any missing level. */
const dig = (source, ...path) => path.reduce((acc, key) => (acc == null ? undefined : acc[key]), source);

// ── configuration ────────────────────────────────────────────────────────────

/**
 * Recruitment scoring policy. Legacy database weights cannot enable affect scoring.
 */
export const resolveWeights = async (_jobId) => ({ ...DEFAULT_WEIGHTS, source: 'content-v2 policy' });

// ── analysis_jobs bookkeeping ────────────────────────────────────────────────

/** Create or reset the tracking row so a queued interview is visible immediately. */
export const enqueueAnalysis = async (interviewId) => {
    const { rows } = await pool.query(
        `INSERT INTO analysis_jobs (interview_id, status, stage, progress)
         VALUES ($1, 'queued', 'Queued', 0)
         ON CONFLICT (interview_id) DO UPDATE
           SET status = 'queued', stage = 'Queued', progress = 0,
               error = NULL, finished_at = NULL, updated_at = NOW()
         RETURNING run_id`,
        [interviewId]
    );
    return rows[0]?.run_id ?? null;
};

const setJobState = async (interviewId, fields) => {
    const columns = Object.keys(fields);
    if (columns.length === 0) return;
    const assignments = columns.map((col, i) => `${col} = $${i + 2}`).join(', ');
    try {
        await pool.query(
            `UPDATE analysis_jobs SET ${assignments}, updated_at = NOW() WHERE interview_id = $1`,
            [interviewId, ...columns.map((col) => fields[col])]
        );
    } catch (err) {
        // Progress bookkeeping must never abort an otherwise-good analysis.
        console.warn(`[ai] could not update analysis_jobs for ${interviewId}: ${err.message}`);
    }
};

// ── progress reporting ───────────────────────────────────────────────────────

const makeReporter = (interviewId, candidateId) => {
    // A step is "done" only once a modality has actually produced a number for at
    // least one answer, so the screen cannot claim work that never happened.
    const done = { 'NLP Analysis': false, 'Final Scoring': false };

    const steps = () => ANALYSIS_STEPS.map((name) => ({ name, done: done[name] }));

    return {
        markModality(modality) {
            if (modality === 'nlp') done['NLP Analysis'] = true;
        },
        markScored() { done['Final Scoring'] = true; },
        steps,
        async push(stage, progress) {
            await setJobState(interviewId, { stage, progress: round2(clamp100(progress)) ?? 0 });
            broadcastNotification(candidateId, {
                type: 'ai_processing_progress',
                interviewId,
                stage,
                progress: Math.round(progress),
                steps: steps(),
            });
        },
    };
};

// ── the pipeline ─────────────────────────────────────────────────────────────

/**
 * Analyse every recorded answer for an interview and write the aggregate score.
 *
 * Never throws: failures are recorded on `analysis_jobs` and broadcast, so the
 * caller can fire this and forget it.
 *
 * @returns {Promise<{ok: boolean, finalScore?: number, error?: string}>}
 */
export const runAnalysis = async (interviewId) => {
    if (inFlight.has(interviewId)) {
        return { ok: false, error: 'Analysis is already running for this interview.' };
    }
    inFlight.add(interviewId);

    let candidateId = null;
    try {
        const { rows: ivRows } = await pool.query(
            `SELECT iv.*, j.title AS job_title, j.hr_id,
                    COALESCE(co.name, 'RecruitaX Corp') AS company,
                    u.name AS candidate_name
               FROM interviews iv
               JOIN jobs j    ON j.job_id = iv.job_id
          LEFT JOIN companies co ON co.company_id = j.company_id
               JOIN users u   ON u.user_id = iv.candidate_id
              WHERE iv.interview_id = $1`,
            [interviewId]
        );
        if (ivRows.length === 0) {
            await setJobState(interviewId, { status: 'failed', error: 'Interview not found.', finished_at: new Date() });
            return { ok: false, error: 'Interview not found.' };
        }

        const iv = ivRows[0];
        candidateId = iv.candidate_id;
        const weights = await resolveWeights(iv.job_id);
        const report = makeReporter(interviewId, candidateId);

        // `attempts` is incremented rather than assigned, so it is set here instead
        // of going through setJobState's assignment builder. Upserted so a retry on
        // an interview that predates the analysis_jobs table still gets tracked.
        await pool.query(
            `INSERT INTO analysis_jobs (interview_id, status, stage, progress, attempts, started_at)
             VALUES ($1, 'running', 'Preparing', 2, 1, NOW())
             ON CONFLICT (interview_id) DO UPDATE
                SET status = 'running', stage = 'Preparing', progress = 2, error = NULL,
                    attempts = analysis_jobs.attempts + 1, started_at = NOW(),
                    finished_at = NULL, updated_at = NOW()`,
            [interviewId]
        );

        broadcastNotification(candidateId, {
            type: 'ai_processing_started',
            interviewId,
            message: 'Analysing your interview…',
            steps: report.steps(),
        });

        // Snapshot once per run so an admin edit cannot change later answers.
        const settings = await getAnalysisSettings();
        await assertAnalysisReady(settings);

        const { rows: responses } = await pool.query(
            `SELECT r.response_id, r.question_id, r.video_url, r.duration_secs,
                    q.question_text, q.model_answer,
                    COALESCE(iq.position, 999) AS position
               FROM responses r
               JOIN questions q ON q.question_id = r.question_id
          LEFT JOIN interview_questions iq
                    ON iq.interview_id = r.interview_id AND iq.question_id = r.question_id
              WHERE r.interview_id = $1
              ORDER BY position ASC, r.submitted_at ASC`,
            [interviewId]
        );

        if (responses.length === 0) {
            const message = 'No recorded answers were uploaded for this interview, so there is nothing to analyse.';
            await setJobState(interviewId, { status: 'failed', stage: 'No responses', error: message, finished_at: new Date() });
            broadcastNotification(candidateId, { type: 'ai_processing_failed', interviewId, error: message });
            return { ok: false, error: message };
        }

        // ── 1. Per-answer analysis ───────────────────────────────────────────
        const analysed = [];
        const failures = [];

        for (let index = 0; index < responses.length; index += 1) {
            const row = responses[index];
            const label = `Answer ${index + 1} of ${responses.length}`;
            await report.push(label, 5 + (index / responses.length) * 80);

            await pool.query(
                `UPDATE responses SET analysis_status = 'running', analysis_error = NULL
                  WHERE response_id = $1`,
                [row.response_id]
            );

            try {
                const result = await analyzeResponse({
                    videoUrl: row.video_url,
                    question: row.question_text ?? '',
                    modelAnswer: row.model_answer ?? '',
                    weights,
                    responseId: row.response_id,
                    questionId: row.question_id,
                    interviewId,
                    settings,
                });

                // Refuse incompatible/stale services and missing evidence. A model
                // failure is not a candidate score of zero.
                result.emotion_score = null;
                result.voice_score = null;
                result.confidence_label = null;
                result.question_score = num(result.nlp_score);
                if (result.fusion?.scoring_version === 'content-v2') await persistResponse(row, result);
                if (result.fusion?.scoring_version !== 'content-v2' || num(result.nlp_score) === null) {
                    throw new Error(result.nlp?.reason || 'Content analysis unavailable; human review required.');
                }
                analysed.push({ row, result });

                if (num(result.nlp_score) !== null) report.markModality('nlp');
                if (num(result.emotion_score) !== null) report.markModality('emotion');
                if (num(result.voice_score) !== null) report.markModality('voice');
                await report.push(label, 5 + ((index + 1) / responses.length) * 80);
            } catch (err) {
                console.error(`[ai] response ${row.response_id} failed: ${err.message}`);
                failures.push({ questionId: row.question_id, error: err.message });
                await pool.query(
                    `UPDATE responses
                        SET analysis_status = 'failed', analysis_error = $2, analyzed_at = NOW()
                      WHERE response_id = $1`,
                    [row.response_id, String(err.message).slice(0, 1000)]
                );
            }
        }

        if (analysed.length === 0) {
            const message = failures[0]?.error
                ? `Analysis incomplete; no final score published. First error: ${failures[0].error}`
                : 'No answer could be analysed.';
            await setJobState(interviewId, {
                status: 'failed', stage: 'Analysis failed',
                error: message.slice(0, 1000), finished_at: new Date(),
            });
            broadcastNotification(candidateId, { type: 'ai_processing_failed', interviewId, error: message });
            return { ok: false, error: message };
        }

        // A missing/silent recording is missing evidence, not a zero mark. Publish
        // an explicitly partial advisory score from the usable answers so one bad
        // upload does not erase the whole completed interview. The failed answer
        // remains visible to HR with its error and the aggregate records coverage.
        if (failures.length > 0) {
            await report.push(`Partial analysis: ${analysed.length} of ${responses.length} answers`, 86);
        }

        // ── 2. Aggregate across answers ──────────────────────────────────────
        await report.push('Final Scoring', 88);
        const aggregate = aggregateResults(analysed, weights, failures, responses.length);

        // ── 3. AI summary over the real transcripts ──────────────────────────
        const transcripts = analysed.map(({ row, result }) => ({
            question: row.question_text ?? '',
            transcript: result.transcript ?? '',
            score: num(result.question_score),
        }));

        let aiSummary = buildTemplateSummary({
            candidateName: iv.candidate_name,
            jobTitle: iv.job_title,
            ...aggregate.metrics,
            finalScore: aggregate.finalScore,
            answered: analysed.length,
            expected: responses.length,
        });
        try {
            const written = await generateSummary({
                candidateName: iv.candidate_name,
                jobTitle: iv.job_title,
                metrics: { ...aggregate.metrics, finalScore: aggregate.finalScore },
                transcripts,
            });
            if (written) aiSummary = written;
        } catch (err) {
            // Groq is optional by design — the template summary already stands.
            console.warn(`[ai] summary generation skipped: ${err.message}`);
        }

        // ── 4. Persist the score ─────────────────────────────────────────────
        await pool.query(
            `INSERT INTO scores (
                interview_id, candidate_id, job_id,
                nlp_score, emotion_score, voice_score, aggregate_score, final_score,
                confidence_score, confidence_label, confident_pct, not_confident_pct,
                wpm, clarity_score, fluency_score, grammar_score,
                completeness_score, similarity_score, ai_summary, explainability
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb)
             ON CONFLICT (interview_id) DO UPDATE SET
                nlp_score          = EXCLUDED.nlp_score,
                emotion_score      = EXCLUDED.emotion_score,
                voice_score        = EXCLUDED.voice_score,
                aggregate_score    = EXCLUDED.aggregate_score,
                final_score        = EXCLUDED.final_score,
                confidence_score   = EXCLUDED.confidence_score,
                confidence_label   = EXCLUDED.confidence_label,
                confident_pct      = EXCLUDED.confident_pct,
                not_confident_pct  = EXCLUDED.not_confident_pct,
                wpm                = EXCLUDED.wpm,
                clarity_score      = EXCLUDED.clarity_score,
                fluency_score      = EXCLUDED.fluency_score,
                grammar_score      = EXCLUDED.grammar_score,
                completeness_score = EXCLUDED.completeness_score,
                similarity_score   = EXCLUDED.similarity_score,
                ai_summary         = EXCLUDED.ai_summary,
                explainability     = EXCLUDED.explainability,
                generated_at       = NOW()`,
            [
                interviewId, candidateId, iv.job_id,
                aggregate.scores.nlp,
                null,
                null,
                aggregate.finalScore,
                aggregate.finalScore,
                aggregate.metrics.confidence,
                aggregate.metrics.confidenceLabel,
                aggregate.metrics.confidentPct,
                aggregate.metrics.notConfidentPct,
                aggregate.metrics.wpm,
                aggregate.metrics.clarity,
                aggregate.metrics.fluency,
                aggregate.metrics.grammar,
                aggregate.metrics.completeness,
                aggregate.metrics.similarity,
                aiSummary,
                JSON.stringify(aggregate.explainability),
            ]
        );
        report.markScored();

        // ── 5. Advisory ranking, awaiting HR review, notifications ───────────
        await report.push('Ranking candidates', 95);
        await recalcRanks(iv.job_id);

        if (iv.application_id) {
            await markAwaitingReview(iv.application_id);
        }

        await pool.query(
            `INSERT INTO notifications (user_id, type, message, action_url)
             VALUES ($1, 'result_ready', $2, $3)`,
            [
                candidateId,
                `Your interview results for ${iv.job_title} are ready. Score: ${aggregate.finalScore}`,
                `/candidate/interview/${interviewId}/feedback`,
            ]
        );

        if (iv.hr_id) {
            await pool.query(
                `INSERT INTO notifications (user_id, type, message, action_url)
                 VALUES ($1, 'application_received', $2, $3)`,
                [
                    iv.hr_id,
                    `${iv.candidate_name} completed the interview for ${iv.job_title} — score ${aggregate.finalScore}.`,
                    `/hr/candidates/${candidateId}?job_id=${iv.job_id}`,
                ]
            );
        }

        const partial = failures.length > 0
            ? `${failures.length} of ${responses.length} answers could not be analysed.`
            : null;

        await setJobState(interviewId, {
            status: 'completed', stage: 'Completed', progress: 100,
            error: partial, finished_at: new Date(),
        });

        broadcastNotification(candidateId, {
            type: 'ai_processing_complete',
            interviewId,
            score: aggregate.finalScore,
            steps: report.steps(),
            message: 'Analysis complete — your results are ready.',
        });

        console.log(
            `[ai] interview ${interviewId} scored ${aggregate.finalScore} ` +
            `(nlp=${aggregate.scores.nlp} emotion=${aggregate.scores.emotion} voice=${aggregate.scores.voice}, ` +
            `weights ${weights.nlp}/${weights.emotion}/${weights.voice} from ${weights.source}` +
            ')'
        );

        return { ok: true, finalScore: aggregate.finalScore, partial };
    } catch (err) {
        console.error(`[ai] analysis crashed for ${interviewId}:`, err);
        await setJobState(interviewId, {
            status: 'failed', stage: 'Analysis failed',
            error: String(err.message).slice(0, 1000), finished_at: new Date(),
        });
        if (candidateId) {
            broadcastNotification(candidateId, {
                type: 'ai_processing_failed', interviewId, error: err.message,
            });
        }
        return { ok: false, error: err.message };
    } finally {
        inFlight.delete(interviewId);
    }
};

/** Write one answer's analysis onto its `responses` row. */
const persistResponse = async (row, result) => {
    await pool.query(
        `UPDATE responses SET
            transcript       = $2,
            duration_secs    = COALESCE($3, duration_secs),
            nlp_score        = $4,
            emotion_score    = $5,
            voice_score      = $6,
            question_score   = $7,
            confidence_label = $8,
            emotion_timeline = $9::jsonb,
            prosody          = $10::jsonb,
            nlp_detail       = $11::jsonb,
            analysis_status  = 'completed',
            analysis_error   = NULL,
            analyzed_at      = NOW()
          WHERE response_id = $1`,
        [
            row.response_id,
            result.transcript ?? '',
            num(result.duration_secs),
            num(result.nlp_score),
            num(result.emotion_score),
            num(result.voice_score),
            num(result.question_score),
            result.confidence_label ?? null,
            JSON.stringify(result.emotion ?? {}),
            JSON.stringify({ ...(result.voice ?? {}), speech: result.speech ?? {}, diagnostics: result.diagnostics ?? null }),
            JSON.stringify({ ...(result.nlp ?? {}), fusion: result.fusion ?? {}, settings: result.settings ?? null }),
        ]
    );
};

/**
 * Roll per-answer results up into the interview-level score.
 *
 * Every modality is averaged only over the answers where it was actually
 * available, then fused with the job weights. The `explainability` payload keeps
 * a record of what was and was not measurable so no number is presented as
 * measured when it was not.
 */
export const aggregateResults = (analysed, weights, failures, expectedCount) => {
    if (expectedCount <= 0 || analysed.length === 0 || analysed.some(({ result }) => num(result.nlp_score) === null)) {
        throw new Error('Incomplete content evidence; no aggregate score can be produced.');
    }
    weights = { ...DEFAULT_WEIGHTS, source: 'content-v2 policy' };
    const results = analysed.map(({ result }) => result);

    const scores = {
        nlp: round2(clamp100(meanOf(results.map((r) => r.nlp_score)))),
        emotion: null,
        voice: null,
    };

    const finalScore = round1(scores.nlp);

    const metrics = {
        confidence: null, confidenceLabel: null, confidentPct: null, notConfidentPct: null,
        wpm: round1(meanOf(results.map(r => dig(r, 'diagnostics', 'audio', 'words_per_minute')))),
        clarity: round2(clamp100(meanOf(results.map(r => {
            const confidence = num(dig(r, 'speech', 'avg_word_confidence'));
            return confidence === null ? null : confidence * 100;
        })))),
        fluency: round2(clamp100(meanOf(results.map(r => dig(r, 'diagnostics', 'audio', 'fluency', 'score'))))),
        grammar: round2(clamp100(meanOf(results.map(r => dig(r, 'nlp', 'grammar', 'score'))))),
        completeness: round2(clamp100(meanOf(results.map(r => dig(r, 'nlp', 'completeness', 'score'))))),
        similarity: round2(meanOf(results.map(r => dig(r, 'nlp', 'similarity', 'score')))),
    };

    const liveWeight = Object.entries(scores)
        .filter(([, value]) => value !== null)
        .reduce((sum, [name]) => sum + (num(weights[name]) ?? 0), 0);

    const modalities = [
        { key: 'nlp', label: 'Answer content (NLP)' },
        { key: 'emotion', label: 'Facial confidence' },
        { key: 'voice', label: 'Vocal delivery' },
    ].map(({ key, label }) => {
        const score = scores[key];
        const requested = num(weights[key]) ?? 0;
        const applied = score !== null && liveWeight > 0 ? (requested / liveWeight) * 100 : 0;
        return {
            modality: key,
            label,
            available: score !== null,
            score,
            weightRequested: round2(requested),
            weightApplied: round2(applied),
            contribution: score !== null ? round2((score * applied) / 100) : 0,
            answersMeasured: results.filter((r) => num(r[`${key}_score`]) !== null).length,
        };
    });

    return {
        scores,
        finalScore,
        metrics,
        explainability: {
            formula: 'final = mean(reference-answer relevance scores); HR review required',
            weightSource: weights.source,
            weights: { nlp: weights.nlp, emotion: weights.emotion, voice: weights.voice },
            scoringVersion: 'content-v2',
            validationStatus: 'unvalidated',
            requiresHumanReview: true,
            note: failures.length
                ? `Partial reference-answer relevance from ${analysed.length} of ${expectedCount} answers. Missing evidence was not scored as zero. HR review is required; this is not a hiring suitability probability.`
                : 'Reference-answer relevance only. No facial or vocal confidence inference. Review transcript and rubric; not a hiring suitability probability.',
            modalities,
            answers: analysed.map(({ row, result }, index) => ({
                position: index + 1,
                questionId: row.question_id,
                question: row.question_text,
                score: num(result.question_score),
                nlp: num(result.nlp_score),
                emotion: null,
                voice: null,
                confidenceLabel: null,
                wpm: num(dig(result, 'diagnostics', 'audio', 'words_per_minute')),
                fluency: num(dig(result, 'diagnostics', 'audio', 'fluency', 'score')),
                modalitiesUnavailable: dig(result, 'fusion', 'modalities_unavailable') ?? [],
                warnings: result.media_warnings ?? [],
            })),
            coverage: {
                expected: expectedCount,
                analysed: analysed.length,
                failed: failures.length,
                failures: failures.slice(0, 10),
            },
        },
    };
};

/** Fire-and-forget wrapper: never lets a rejection escape into the event loop. */
export const runAnalysisDetached = (interviewId) => {
    setImmediate(() => {
        runAnalysis(interviewId).catch((err) => {
            console.error(`[ai] detached analysis rejected for ${interviewId}:`, err);
        });
    });
};

export default { runAnalysis, runAnalysisDetached, enqueueAnalysis, resolveWeights, ANALYSIS_STEPS };
