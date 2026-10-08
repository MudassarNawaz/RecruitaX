import { Router } from 'express';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { UPLOAD_ROOT, resolveUpload } from '../utils/mediaPaths.js';

export const canReadMedia = async (user, url) => {
    if (!resolveUpload(url)) return false;
    // Profiles are available to their owner or the HR who received an application.
    // Recordings belong to a particular interview/job, not all HR viewing a CV.
    const { rows } = await pool.query(`
        SELECT 1 FROM candidate_profiles p
        WHERE (p.resume_url=$1 OR p.profile_photo_url=$1) AND
          ($3='admin' OR p.user_id=$2 OR ($3='hr_manager' AND EXISTS (
            SELECT 1 FROM applications a JOIN jobs j ON j.job_id=a.job_id
            WHERE a.candidate_id=p.user_id AND j.hr_id=$2)))
        UNION ALL
        SELECT 1 FROM responses r JOIN interviews i ON i.interview_id=r.interview_id
          JOIN jobs j ON j.job_id=i.job_id
        WHERE r.video_url=$1 AND ($3='admin' OR i.candidate_id=$2 OR ($3='hr_manager' AND j.hr_id=$2))
        LIMIT 1`, [url, user.userId, user.role]);
    return rows.length > 0;
};

const router = Router();
router.post('/access', requireAuth, async (req, res, next) => {
    const paths = req.body.paths;
    if (!Array.isArray(paths) || paths.length > 20 || paths.some(p => !resolveUpload(p))) {
        return res.status(400).json({ detail: 'Provide up to 20 valid upload paths.' });
    }
    try {
        const urls = {};
        for (const file of new Set(paths)) {
            if (!await canReadMedia(req.user, file)) continue;
            const remaining = req.user.expiresAt ? req.user.expiresAt - Math.floor(Date.now() / 1000) : 300;
            const ticket = jwt.sign({ purpose: 'media', path: file, authVersion: req.user.authVersion }, process.env.JWT_SECRET,
                { subject: req.user.userId, audience: 'recruitax-media', algorithm: 'HS256', expiresIn: Math.max(1, Math.min(300, remaining)) });
            urls[file] = `${file}?ticket=${encodeURIComponent(ticket)}`;
        }
        res.set('Cache-Control', 'no-store').json({ urls });
    } catch (error) { next(error); }
});

// Short-lived, exact-file tickets keep the main session JWT out of URLs and
// support native <video> Range requests without downloading whole recordings.
export const servePrivateUpload = async (req, res, next) => {
    const file = `/uploads${req.path}`;
    const target = resolveUpload(file);
    res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" });
    if (!target) return res.status(404).json({ detail: 'File not found.' });
    let claims;
    try {
        claims = jwt.verify(req.query.ticket, process.env.JWT_SECRET, { algorithms: ['HS256'], audience: 'recruitax-media' });
        if (claims.purpose !== 'media' || claims.path !== file || !claims.sub) throw new Error('Invalid ticket');
    } catch { return res.status(401).json({ detail: 'A valid, unexpired media ticket is required.' }); }
    try {
        const { rows } = await pool.query('SELECT role,is_active,auth_version FROM users WHERE user_id=$1', [claims.sub]);
        const user = rows[0];
        if (!user?.is_active || user.auth_version !== claims.authVersion || !await canReadMedia({ userId: claims.sub, role: user.role }, file)) {
            return res.status(403).json({ detail: 'File access denied.' });
        }
        const [root, resolved] = await Promise.all([realpath(UPLOAD_ROOT), realpath(target)]);
        const relative = path.relative(root, resolved);
        if (relative.startsWith('..') || path.isAbsolute(relative)) return res.sendStatus(403);
        if (file.startsWith('/uploads/resumes/')) res.attachment(path.basename(file));
        res.sendFile(resolved, { cacheControl: false, dotfiles: 'deny' }, error => { if (error) next(error); });
    } catch (error) {
        if (error.code === 'ENOENT') return res.status(404).json({ detail: 'File not found.' });
        next(error);
    }
};

export default router;
