// backend/utils/analysisClient.js — HTTP client for the Python AI service.
//
// Node calls the service once per recorded answer. Keeping the call per-response
// (rather than per-interview) means each request is a single 30-90 s round trip
// instead of one connection held open for the whole interview. Requests use the
// private service key; Node stays the only writer to Postgres.
import fs from 'fs';
import { resolveUpload } from './mediaPaths.js';

const SERVICE_URL = (process.env.ANALYSIS_SERVICE_URL || 'http://127.0.0.1:8100').replace(/\/+$/, '');

// CPU transcription and answer-content inference can take minutes per answer.
const TIMEOUT_MS = Number.parseInt(process.env.ANALYSIS_TIMEOUT_MS ?? '', 10) || 300_000;
const HEALTH_TIMEOUT_MS = 5_000;

const serviceError = (message, code, retryable = false) => Object.assign(
    new Error(message), { status: 503, code, retryable },
);

/** Absolute path on disk for a stored `/uploads/responses/...` URL. */
export const resolveVideoPath = (videoUrl) => {
    if (!videoUrl) return null;
    return typeof videoUrl === 'string' && videoUrl.startsWith('/uploads/responses/') ? resolveUpload(videoUrl) : null;
};

const request = async (endpoint, { method = 'GET', body, timeoutMs = TIMEOUT_MS } = {}) => {
    let response;
    let text;
    try {
        response = await fetch(`${SERVICE_URL}${endpoint}`, {
            method,
            headers: { ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...(process.env.ANALYSIS_API_KEY ? { 'X-Analysis-Key': process.env.ANALYSIS_API_KEY } : {}) },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(timeoutMs),
        });
        text = await response.text();
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            throw serviceError('AI service timed out. Ask the administrator to check the analysis service before retrying.', 'AI_TIMEOUT');
        }
        throw serviceError('AI service is unreachable or still starting. Ask the administrator to start the AI service and wait for its models to be ready, then retry.', 'AI_UNREACHABLE');
    }
    let payload = null;
    try {
        payload = text ? JSON.parse(text) : null;
    } catch {
        throw serviceError('AI service returned an invalid response. Check ANALYSIS_SERVICE_URL and the AI service logs.', 'AI_INVALID_RESPONSE');
    }

    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            throw serviceError('AI service authentication failed. The administrator must configure the same ANALYSIS_API_KEY for the backend and AI service.', 'AI_AUTH_FAILED');
        }
        const error = new Error(typeof payload?.detail === 'string' ? payload.detail : `AI service returned ${response.status}`);
        error.status = response.status;
        // 4xx means this answer will never succeed (bad file, unreadable path);
        // only 5xx and network faults are worth a second attempt.
        error.retryable = response.status >= 500;
        throw error;
    }
    return payload;
};

/** Readiness is stronger than /health: required models and protocol must match. */
export const assertAnalysisReady = async (settings) => {
    const data = await request('/models/status', { timeoutMs: HEALTH_TIMEOUT_MS });
    if (data?.scoring_version !== 'content-v2') {
        throw serviceError('The AI service is outdated or incompatible. Restart the current RecruitaX AI service before retrying.', 'AI_INCOMPATIBLE');
    }
    if (data?.diagnostics_schema !== 'recording-v2-fluency') {
        throw serviceError('The AI service is missing fluency diagnostics. Stop the process on port 8100 and restart the current RecruitaX AI service.', 'AI_INCOMPATIBLE');
    }
    if (data.ready !== true) {
        throw serviceError('AI models are not ready. Ask the administrator to check model loading and FFmpeg in the AI service logs, then retry.', 'AI_NOT_READY');
    }
    if (settings && (!data.analysis_options_v1 || data.components?.whisper?.model !== settings.speech_model)) {
        throw serviceError('AI settings require an updated service or a different Whisper model. Restart the AI service with the selected model; use dev:ai locally.', 'AI_SETTINGS_PENDING');
    }
    return data;
};

/**
 * Analyse one recorded answer.
 *
 * @param {object}  args
 * @param {string}  args.videoUrl      stored URL, e.g. /uploads/responses/x.webm
 * @param {string}  args.question      question text that was asked
 * @param {string}  args.modelAnswer   recruiter's reference answer ('' if none)
 * @param {object}  args.weights       { nlp, emotion, voice } from the database
 * @returns {Promise<object>} the service's analysis payload
 */
export const analyzeResponse = async ({
    videoUrl,
    question = '',
    modelAnswer = '',
    weights,
    responseId = null,
    questionId = null,
    interviewId = null,
    settings,
}) => {
    const videoPath = resolveVideoPath(videoUrl);
    if (!videoPath) throw Object.assign(new Error('Response has no video file.'), { retryable: false });
    if (!fs.existsSync(videoPath)) {
        throw Object.assign(
            new Error(`Recorded video is missing from disk: ${videoUrl}`),
            { retryable: false },
        );
    }

    const body = {
        ...(settings ? { options: settings } : {}),
        video_path: videoPath,
        question,
        model_answer: modelAnswer ?? '',
        response_id: responseId,
        question_id: questionId,
        interview_id: interviewId,
        weights: {
            nlp: Number(weights?.nlp ?? 100),
            emotion: Number(weights?.emotion ?? 0),
            voice: Number(weights?.voice ?? 0),
        },
    };

    try {
        return await request('/analyze/response', { method: 'POST', body });
    } catch (err) {
        if (err.retryable === false) throw err;
        // One retry: the usual cause is the service still building a model on its
        // first request, or a transient timeout under load.
        console.warn(`[ai] retrying response ${responseId ?? ''}: ${err.message}`);
        return await request('/analyze/response', { method: 'POST', body });
    }
};

/** Liveness check — used by the admin System Monitor and before a run starts. */
export const serviceHealth = async () => {
    try {
        const data = await request('/health', { timeoutMs: HEALTH_TIMEOUT_MS });
        return { online: true, url: SERVICE_URL, ...data };
    } catch (err) {
        return { online: false, url: SERVICE_URL, error: err.message };
    }
};

/** Which models actually loaded, so a partially-installed service is visible. */
export const modelsStatus = async () => {
    try {
        const data = await request('/models/status', { timeoutMs: 15_000 });
        return { online: true, url: SERVICE_URL, ...data };
    } catch (err) {
        return { online: false, url: SERVICE_URL, error: err.message };
    }
};

export const ANALYSIS_SERVICE_URL = SERVICE_URL;

// Practice is processed by the private service without database records or a
// permanent upload URL. No candidate identity is sent to the model service.
export const analyzePractice = ({ recording, extension, question, modelAnswer, settings }) => request('/analyze/practice', {
    method: 'POST', body: { recording: recording.toString('base64'), extension,
        question, model_answer: modelAnswer, options: settings },
});
