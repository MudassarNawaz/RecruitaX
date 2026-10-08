import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { analyzePractice, assertAnalysisReady } from '../utils/analysisClient.js';
import { getAnalysisSettings } from '../utils/analysisSettings.js';
import { ensureLocalAIService } from '../utils/localAIService.js';
import { practiceQuestions } from '../utils/practiceQuestions.js';

export function createPracticeRouter({ authenticate = requireAuth, analyze = analyzePractice,
    ready = assertAnalysisReady, settings = getAnalysisSettings } = {}) {
    const router = Router();
    const active = new Set();
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 } }).single('recording');
    router.use(authenticate, requireRole('candidate'));
    router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
    router.get('/questions', (_req, res) => res.json(practiceQuestions.map(({ id, text }) => ({ id, text }))));
    router.get('/ready', async (_req, res) => {
        try { await ready(await settings()); res.json({ ready: true }); }
        catch (error) {
            const recovery = error.code === 'AI_UNREACHABLE' ? ensureLocalAIService() : { starting: false };
            const detail = recovery.starting
                ? 'AI service is starting and loading its models. Wait a moment, then start practice again.'
                : error.message;
            res.status(error.status || 503).json({ detail });
        }
    });
    router.post('/evaluate', (req, res, next) => {
        // Bound concurrent uploads/inference before allocating recording memory.
        if (active.has(req.user.userId) || active.size >= 2) return res.status(429).json({ detail: 'Practice analysis is busy. Please retry shortly.' });
        active.add(req.user.userId);
        upload(req, res, async (uploadError) => {
            try {
                if (uploadError) return res.status(uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ detail: 'Upload one WebM or MP4 recording, maximum 5 MB.' });
                const question = practiceQuestions.find(item => item.id === req.body.question_id);
                if (!question) return res.status(400).json({ detail: 'Choose a valid practice question.' });
                const buffer = req.file?.buffer;
                const webm = buffer?.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
                const mp4 = buffer?.subarray(4, 8).toString() === 'ftyp';
                if (!buffer?.length || (!webm && !mp4)) return res.status(400).json({ detail: 'A valid WebM or MP4 recording is required.' });
                const options = await settings();
                await ready(options);
                const result = await analyze({ recording: buffer, extension: webm ? '.webm' : '.mp4',
                    question: question.text, modelAnswer: question.reference, settings: options });
                const score = typeof result.question_score === 'number' && Number.isFinite(result.question_score) ? result.question_score : null;
                res.json({ questionId: question.id, transcript: result.transcript || '', score,
                    note: result.nlp?.reason || 'Answer-content comparison with an example response; alternative answers can also be valid.',
                    exampleAnswer: question.reference,
                    wordsPerMinute: result.diagnostics?.audio?.words_per_minute ?? null,
                    pauseCount: result.diagnostics?.audio?.pause_count ?? null });
            } catch (error) {
                if (!res.headersSent) res.status(error.status >= 400 && error.status < 600 ? error.status : 503).json({ detail: error.message || 'Practice analysis failed. Please retry.' });
            } finally {
                if (req.file) req.file.buffer = null;
                active.delete(req.user.userId);
            }
        });
    });
    return router;
}
export default createPracticeRouter();
