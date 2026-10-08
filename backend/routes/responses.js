// backend/routes/responses.js — Video response submission (multipart)
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { UPLOAD_ROOT, resolveUpload } from '../utils/mediaPaths.js';

const router = Router();

// Ensure uploads directory exists
const uploadDir = path.join(UPLOAD_ROOT, 'responses');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Filename parts come from the request body, so strip anything that could escape
// the upload directory or confuse the filesystem.
const safeSegment = (value, fallback) => {
    const cleaned = String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
    return cleaned.length > 0 ? cleaned.slice(0, 64) : fallback;
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        // Only .webm is produced by MediaRecorder; never trust the client extension.
        const ext = path.extname(file.originalname).toLowerCase() === '.mp4' ? '.mp4' : '.webm';
        const session = safeSegment(req.body.session_id, 'nosession');
        const question = safeSegment(req.body.question_id, 'noquestion');
        cb(null, `${session}_${question}_${Date.now()}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max per answer
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('video/')) cb(null, true);
        else cb(new Error('Only video files are accepted.'));
    },
});

const removeUpload = (videoUrl) => {
    if (!videoUrl) return;
    const absolute = resolveUpload(videoUrl);
    // Guard against deleting anything outside the responses directory.
    if (!absolute || path.dirname(absolute) !== uploadDir) return;
    fs.promises.unlink(absolute).catch(() => { });
};

// POST /api/responses — one recorded answer
router.post('/', requireAuth, requireRole('candidate'), upload.single('video'), async (req, res) => {
    const { session_id, question_id, interview_id, duration_secs } = req.body;

    const videoUrl = req.file ? `/uploads/responses/${req.file.filename}` : null;

    if (!question_id) {
        removeUpload(videoUrl);
        return res.status(400).json({ detail: 'question_id is required.' });
    }
    if (!videoUrl) {
        return res.status(400).json({ detail: 'A video file is required.' });
    }

    try {
        // A response is accepted only through the server-created session for an
        // approved, in-progress interview, and only for a question assigned to it.
        // The explicit interview_id is retained as a consistency check, never as an
        // authorisation fallback.
        if (!session_id || !interview_id) {
            removeUpload(videoUrl);
            return res.status(400).json({
                detail: 'An active interview session is required. Please restart the interview.',
            });
        }

        const { rows: sessionRows } = await pool.query(
            `SELECT iv.interview_id
               FROM interviews iv
               JOIN applications a ON a.application_id=iv.application_id
               JOIN interview_questions iq ON iq.interview_id=iv.interview_id AND iq.question_id=$1
              WHERE iv.interview_id=$2
                AND iv.session_id=$3
                AND iv.candidate_id=$4
                AND iv.status='in_progress'
                AND a.interview_approved_at IS NOT NULL`,
            [question_id, interview_id, session_id, req.user.userId],
        );
        const interviewId = sessionRows[0]?.interview_id;
        if (!interviewId) {
            removeUpload(videoUrl);
            return res.status(409).json({
                detail: 'This answer does not belong to an active, HR-approved interview session.',
            });
        }

        const duration = Number.parseFloat(duration_secs);
        if (!Number.isFinite(duration) || duration <= 0 || duration > 900) {
            removeUpload(videoUrl);
            return res.status(400).json({ detail: 'Answer duration must be between 1 and 900 seconds.' });
        }

        const { rows: existing } = await pool.query(
            'SELECT video_url FROM responses WHERE interview_id = $1 AND question_id = $2',
            [interviewId, question_id]
        );

        const { rows } = await pool.query(
            `INSERT INTO responses
               (interview_id, question_id, candidate_id, video_url, duration_secs, analysis_status)
             VALUES ($1,$2,$3,$4,$5,'pending')
             ON CONFLICT (interview_id, question_id) DO UPDATE SET
               video_url        = EXCLUDED.video_url,
               duration_secs    = EXCLUDED.duration_secs,
               submitted_at     = NOW(),
               analysis_status  = 'pending',
               analysis_error   = NULL,
               transcript       = NULL,
               nlp_score        = NULL,
               emotion_score    = NULL,
               voice_score      = NULL,
               question_score   = NULL,
               confidence_label = NULL,
               emotion_timeline = NULL,
               prosody          = NULL,
               nlp_detail       = NULL,
               analyzed_at      = NULL
             RETURNING response_id`,
            [
                interviewId,
                question_id,
                req.user.userId,
                videoUrl,
                duration,
            ]
        );

        // A re-recorded answer replaces the old file on disk.
        const previousUrl = existing[0]?.video_url;
        if (previousUrl && previousUrl !== videoUrl) removeUpload(previousUrl);

        return res.status(201).json({
            message: 'Response submitted.',
            response_id: rows[0].response_id,
            interview_id: interviewId,
            video_url: videoUrl,
        });
    } catch (err) {
        console.error('[POST /api/responses]', err.message);
        removeUpload(videoUrl);
        return res.status(500).json({ detail: 'Failed to submit response.' });
    }
});

// Serve uploaded response files statically (for HR review)
export { uploadDir };
export default router;
