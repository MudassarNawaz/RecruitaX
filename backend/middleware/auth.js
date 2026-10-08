// backend/middleware/auth.js — JWT authentication middleware
import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';

const jwtSecret = () => process.env.JWT_SECRET;

// Shared by HTTP, private media and notification sockets. Always re-check the
// database: account deactivation/password changes revoke existing credentials.
export const authenticateToken = async (token) => {
    const secret = jwtSecret();
    if (!secret || secret.length < 32) throw Object.assign(new Error('Authentication is not configured.'), { status: 503 });
    let payload;
    try {
        payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
        if (!payload.userId || payload.purpose || typeof payload.authVersion !== 'number') throw new Error('Invalid claims');
    } catch {
        throw Object.assign(new Error('Invalid or expired token.'), { status: 401 });
    }
    const { rows } = await pool.query('SELECT email, role, is_active, auth_version FROM users WHERE user_id=$1', [payload.userId]);
    const user = rows[0];
    if (!user?.is_active || user.auth_version !== payload.authVersion) {
        throw Object.assign(new Error('Your session is no longer valid. Please sign in again.'), { status: 401 });
    }
    return { userId: payload.userId, email: user.email, role: user.role, authVersion: user.auth_version, expiresAt: payload.exp };
};

export const requireAuth = async (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ detail: 'Authentication required.' });
    }

    const token = header.slice(7);
    try {
        req.user = await authenticateToken(token);
        next();
    } catch (err) {
        return res.status(err.status || 503).json({ detail: err.status ? err.message : 'Authentication service temporarily unavailable.' });
    }
};

/**
 * Populates `req.user` when a valid token is present, but never rejects.
 *
 * Used by the public job endpoints, which must stay readable without logging in
 * yet need to know who is asking so they can report whether that candidate has
 * already applied. A bad or expired token is treated as "not logged in" rather
 * than an error, so a stale token in a browser tab still shows the listings.
 */
export const optionalAuth = async (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return next();

    try {
        req.user = await authenticateToken(header.slice(7));
    } catch {
        // Anonymous — deliberately not an error on a public route.
    }
    return next();
};
