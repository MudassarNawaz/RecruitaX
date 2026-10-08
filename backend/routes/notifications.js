// backend/routes/notifications.js — Notification endpoints
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /api/notifications
router.get('/', requireAuth, async (req, res) => {
    const { page = 1, size = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(size);

    try {
        const { rows } = await pool.query(
            `SELECT * FROM notifications WHERE user_id=$1
       ORDER BY is_read ASC, sent_at DESC
       LIMIT $2 OFFSET $3`,
            [req.user.userId, parseInt(size), offset]
        );

        const { rows: cnt } = await pool.query(
            'SELECT COUNT(*) FROM notifications WHERE user_id=$1', [req.user.userId]
        );

        return res.json({
            items: rows.map(n => ({
                notif_id: n.notif_id,
                type: n.type,
                message: n.message,
                sent_at: n.sent_at,
                is_read: n.is_read,
                action_url: n.action_url,
            })),
            total: parseInt(cnt[0].count, 10),
            page: parseInt(page),
            size: parseInt(size),
        });
    } catch (err) {
        console.error('[GET /api/notifications]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch notifications.' });
    }
});

// GET /api/notifications/unread-count
router.get('/unread-count', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            "SELECT COUNT(*) FROM notifications WHERE user_id=$1 AND is_read=FALSE",
            [req.user.userId]
        );
        return res.json({ count: parseInt(rows[0].count, 10) });
    } catch (err) {
        return res.status(500).json({ detail: 'Server error.' });
    }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', requireAuth, async (req, res) => {
    try {
        await pool.query("UPDATE notifications SET is_read=TRUE WHERE user_id=$1", [req.user.userId]);
        return res.json({ message: 'All notifications marked as read.' });
    } catch (err) {
        return res.status(500).json({ detail: 'Server error.' });
    }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', requireAuth, async (req, res) => {
    try {
        await pool.query(
            "UPDATE notifications SET is_read=TRUE WHERE notif_id=$1 AND user_id=$2",
            [req.params.id, req.user.userId]
        );
        return res.json({ message: 'Notification marked as read.' });
    } catch (err) {
        return res.status(500).json({ detail: 'Server error.' });
    }
});

export default router;
