// backend/routes/candidates.js — Candidate profile, dashboard, and resume
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { UPLOAD_ROOT } from '../utils/mediaPaths.js';

const router = Router();

// Resume upload storage
const resumeDir = path.join(UPLOAD_ROOT, 'resumes');
if (!fs.existsSync(resumeDir)) fs.mkdirSync(resumeDir, { recursive: true });
const photoDir = path.join(UPLOAD_ROOT, 'profile-photos');
if (!fs.existsSync(photoDir)) fs.mkdirSync(photoDir, { recursive: true });

const resumeStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, resumeDir),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `${req.user.userId}_${randomUUID()}_resume${ext.toLowerCase()}`);
    },
});
const uploadResume = multer({
    storage: resumeStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    fileFilter: (req, file, cb) => {
        const allowed = ['.pdf', '.doc', '.docx'];
        if (allowed.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
        else cb(new Error('Only PDF and DOCX files allowed.'));
    },
}).single('resume');

const photoStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, photoDir),
    filename: (req, file, cb) => cb(null, `${req.user.userId}_${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});
const uploadPhoto = multer({
    storage: photoStorage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
        const extensions = { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'] };
        if (allowed.has(file.mimetype) && extensions[file.mimetype].includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
        else cb(new Error('Use a JPG, PNG, or WebP image up to 5 MB.'));
    },
}).single('photo');

// GET /api/candidates/dashboard
//
// Returns the counts plus the two recent lists and the best AI score, because the
// dashboard renders all of them — previously only the counts were real and the rest
// of the screen fell back to invented applications and interviews.
router.get('/dashboard', requireAuth, requireRole('candidate'), async (req, res) => {
    const userId = req.user.userId;
    try {
        const [appsRes, completedRes, shortlistRes, pendingRes, nextIvRes, bestRes, recentAppsRes, recentIvsRes] =
            await Promise.all([
                pool.query('SELECT COUNT(*) FROM applications WHERE candidate_id=$1', [userId]),
                pool.query("SELECT COUNT(*) FROM interviews WHERE candidate_id=$1 AND status='completed'", [userId]),
                pool.query("SELECT COUNT(*) FROM applications WHERE candidate_id=$1 AND status='shortlisted'", [userId]),
                pool.query("SELECT COUNT(*) FROM interviews WHERE candidate_id=$1 AND status='scheduled'", [userId]),
                pool.query(
                    `SELECT iv.interview_id, j.title AS job_title, co.name AS company_name, iv.scheduled_at
             FROM interviews iv
             JOIN jobs j ON j.job_id = iv.job_id
        LEFT JOIN companies co ON co.company_id = j.company_id
            WHERE iv.candidate_id=$1 AND iv.status IN ('scheduled','in_progress')
            ORDER BY iv.scheduled_at ASC NULLS LAST LIMIT 1`,
                    [userId]
                ),
                // The actual best completed score and its components; null when
                // this candidate has not received an AI score yet.
                pool.query(
                    `SELECT final_score, nlp_score, emotion_score, voice_score
                       FROM scores
                      WHERE candidate_id=$1 AND final_score IS NOT NULL
                      ORDER BY final_score DESC, generated_at DESC NULLS LAST
                      LIMIT 1`,
                    [userId],
                ),
                pool.query(
                    `SELECT a.application_id, a.status, a.applied_at,
                    j.title AS job_title, co.name AS company_name,
                    s.final_score
               FROM applications a
               JOIN jobs j ON j.job_id = a.job_id
          LEFT JOIN companies co ON co.company_id = j.company_id
          LEFT JOIN interviews iv ON iv.application_id = a.application_id
          LEFT JOIN scores s ON s.interview_id = iv.interview_id
              WHERE a.candidate_id = $1
              ORDER BY a.applied_at DESC LIMIT 5`,
                    [userId]
                ),
                pool.query(
                    `SELECT iv.interview_id, iv.completed_at,
                    j.title AS job_title, co.name AS company_name,
                    s.final_score, s.confidence_label
               FROM interviews iv
               JOIN jobs j ON j.job_id = iv.job_id
          LEFT JOIN companies co ON co.company_id = j.company_id
          LEFT JOIN scores s ON s.interview_id = iv.interview_id
              WHERE iv.candidate_id = $1 AND iv.status = 'completed'
              ORDER BY iv.completed_at DESC NULLS LAST LIMIT 5`,
                    [userId]
                ),
            ]);

        const nextIv = nextIvRes.rows[0];
        const bestRow = bestRes.rows[0];
        const numberOrNull = value => {
            const parsed = Number.parseFloat(value);
            return Number.isFinite(parsed) ? Math.round(parsed * 10) / 10 : null;
        };
        const best = numberOrNull(bestRow?.final_score);

        return res.json({
            pending_interviews: parseInt(pendingRes.rows[0].count, 10),
            applications_count: parseInt(appsRes.rows[0].count, 10),
            completed_interviews: parseInt(completedRes.rows[0].count, 10),
            shortlisted_count: parseInt(shortlistRes.rows[0].count, 10),
            best_score: best,
            best_score_detail: best === null ? null : {
                final_score: best,
                nlp_score: numberOrNull(bestRow.nlp_score),
                emotion_score: numberOrNull(bestRow.emotion_score),
                voice_score: numberOrNull(bestRow.voice_score),
            },
            next_interview: nextIv
                ? {
                    interview_id: nextIv.interview_id,
                    job_title: nextIv.job_title,
                    company: nextIv.company_name || 'RecruitaX',
                    scheduled_at: nextIv.scheduled_at,
                }
                : null,
            recent_applications: recentAppsRes.rows.map((r) => ({
                application_id: r.application_id,
                job_title: r.job_title,
                company: r.company_name || '—',
                status: r.status,
                applied_at: r.applied_at,
                score: r.final_score === null ? null : Number.parseFloat(r.final_score),
            })),
            recent_interviews: recentIvsRes.rows.map((r) => ({
                interview_id: r.interview_id,
                job_title: r.job_title,
                company: r.company_name || '—',
                completed_at: r.completed_at,
                score: r.final_score === null ? null : Number.parseFloat(r.final_score),
                confidence_label: r.confidence_label ?? null,
            })),
        });
    } catch (err) {
        console.error('[GET /api/candidates/dashboard]', err.message);
        return res.status(500).json({ detail: 'Failed to load dashboard.' });
    }
});

// GET /api/candidates/profile
router.get('/profile', requireAuth, requireRole('candidate'), async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.created_at,
              cp.skills_profile, cp.years_of_experience,
              cp.linkedin_url, cp.portfolio_url, cp.headline, cp.bio, cp.resume_url, cp.profile_photo_url
       FROM users u
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.user_id
       WHERE u.user_id = $1`,
            [req.user.userId]
        );
        if (rows.length === 0) return res.status(404).json({ detail: 'Profile not found.' });
        return res.json(rows[0]);
    } catch (err) {
        console.error('[GET /api/candidates/profile]', err.message);
        return res.status(500).json({ detail: 'Failed to load profile.' });
    }
});

// PUT /api/candidates/profile
router.put('/profile', requireAuth, requireRole('candidate'), async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const has = key => Object.hasOwn(body, key);
    const cleanText = (key, maximum) => {
        if (!has(key)) return undefined;
        if (typeof body[key] !== 'string' || body[key].trim().length > maximum) {
            throw Object.assign(new Error(`${key} must be text up to ${maximum} characters.`), { status: 400 });
        }
        return body[key].trim();
    };

    try {
        const name = cleanText('name', 120);
        const phone = cleanText('phone', 40);
        const headline = cleanText('headline', 180);
        const bio = cleanText('bio', 3000);
        let skills;
        if (has('skills_profile')) {
            if (!Array.isArray(body.skills_profile) || body.skills_profile.length > 30
                || body.skills_profile.some(skill => typeof skill !== 'string' || skill.trim().length < 1 || skill.trim().length > 60)) {
                return res.status(400).json({ detail: 'Provide up to 30 skills, each 1 to 60 characters.' });
            }
            skills = [...new Set(body.skills_profile.map(skill => skill.trim()))];
        }
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(`UPDATE users SET
                name=CASE WHEN $1 THEN $2 ELSE name END,
                phone=CASE WHEN $3 THEN $4 ELSE phone END
                WHERE user_id=$5`, [has('name'), name, has('phone'), phone || null, req.user.userId]);
            await client.query('INSERT INTO candidate_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [req.user.userId]);
            await client.query(`UPDATE candidate_profiles SET
                skills_profile=CASE WHEN $1 THEN $2::jsonb ELSE skills_profile END,
                headline=CASE WHEN $3 THEN $4 ELSE headline END,
                bio=CASE WHEN $5 THEN $6 ELSE bio END
                WHERE user_id=$7`, [has('skills_profile'), skills ? JSON.stringify(skills) : null,
                has('headline'), headline || null, has('bio'), bio || null, req.user.userId]);
            const { rows } = await client.query(
                `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.created_at,
                    cp.skills_profile, cp.years_of_experience, cp.linkedin_url, cp.portfolio_url,
                    cp.headline, cp.bio, cp.resume_url, cp.profile_photo_url
                   FROM users u LEFT JOIN candidate_profiles cp ON cp.user_id=u.user_id
                  WHERE u.user_id=$1`, [req.user.userId]);
            await client.query('COMMIT');
            return res.json(rows[0]);
        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            throw error;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error('[PUT /api/candidates/profile]', err.message);
        return res.status(err.status || 500).json({ detail: err.status ? err.message : 'Failed to update profile.' });
    }
});

// POST /api/candidates/resume
router.post('/resume', requireAuth, requireRole('candidate'), (req, res) => {
    uploadResume(req, res, async (err) => {
        if (err) return res.status(400).json({ detail: err.message });
        if (!req.file) return res.status(400).json({ detail: 'No file uploaded.' });

        const resumeUrl = `/uploads/resumes/${req.file.filename}`;
        try {
            await pool.query(
                `INSERT INTO candidate_profiles (user_id, resume_url)
         VALUES ($1,$2)
         ON CONFLICT (user_id) DO UPDATE SET resume_url = $2`,
                [req.user.userId, resumeUrl]
            );
            return res.json({ resume_url: resumeUrl, message: 'Resume uploaded successfully.' });
        } catch (dbErr) {
            console.error('[POST /api/candidates/resume]', dbErr.message);
            return res.status(500).json({ detail: 'Failed to save resume.' });
        }
    });
});

// DELETE /api/candidates/resume — removing the CV also prevents new applications
// until the candidate uploads a replacement.
router.delete('/resume', requireAuth, requireRole('candidate'), async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT resume_url FROM candidate_profiles WHERE user_id=$1',
            [req.user.userId],
        );
        const resumeUrl = rows[0]?.resume_url;
        await pool.query('UPDATE candidate_profiles SET resume_url=NULL WHERE user_id=$1', [req.user.userId]);
        if (resumeUrl?.startsWith('/uploads/resumes/')) {
            const filePath = path.join(resumeDir, path.basename(resumeUrl));
            fs.promises.unlink(filePath).catch(() => {});
        }
        return res.json({ message: 'Resume removed.' });
    } catch (err) {
        console.error('[DELETE /api/candidates/resume]', err.message);
        return res.status(500).json({ detail: 'Failed to remove resume.' });
    }
});

// POST /api/candidates/photo — a candidate-controlled profile image. SVG is not
// accepted because uploaded SVG can contain active content in a browser.
router.post('/photo', requireAuth, requireRole('candidate'), (req, res) => {
    uploadPhoto(req, res, async (err) => {
        if (err) return res.status(400).json({ detail: err.message });
        if (!req.file) return res.status(400).json({ detail: 'No image uploaded.' });

        const photoUrl = `/uploads/profile-photos/${req.file.filename}`;
        try {
            const existing = await pool.query(
                'SELECT profile_photo_url FROM candidate_profiles WHERE user_id=$1',
                [req.user.userId],
            );
            const { rows } = await pool.query(
                `INSERT INTO candidate_profiles (user_id, profile_photo_url)
                 VALUES ($1,$2)
                 ON CONFLICT (user_id) DO UPDATE SET profile_photo_url=EXCLUDED.profile_photo_url
                 RETURNING profile_photo_url`,
                [req.user.userId, photoUrl],
            );
            const previous = existing.rows[0]?.profile_photo_url;
            if (previous?.startsWith('/uploads/profile-photos/')) {
                fs.promises.unlink(path.join(photoDir, path.basename(previous))).catch(() => {});
            }
            return res.status(201).json({ profile_photo_url: rows[0].profile_photo_url, message: 'Profile photo uploaded.' });
        } catch (dbErr) {
            console.error('[POST /api/candidates/photo]', dbErr.message);
            return res.status(500).json({ detail: 'Failed to save profile photo.' });
        }
    });
});

export default router;
