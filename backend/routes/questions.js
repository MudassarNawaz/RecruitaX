// backend/routes/questions.js — Question bank management (Admin)
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();
const guard = [requireAuth, requireRole('admin', 'hr_manager')];

const mapQuestion = (q) => ({
    question_id: q.question_id,
    question_text: q.question_text,
    model_answer: q.model_answer,
    category: q.category,
    difficulty: q.difficulty,
    time_limit_secs: q.time_limit_secs,
    used_count: Number.parseInt(q.used_count, 10) || 0,
    is_active: q.is_active,
    created_at: q.created_at,
});

// GET /api/questions
router.get('/', ...guard, async (req, res) => {
    const { page = 1, size = 20, category, difficulty, search } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(size);
    const conditions = ['q.is_active = TRUE'];
    const params = [];
    let idx = 1;

    if (category) { conditions.push(`q.category = $${idx}`); params.push(category); idx++; }
    if (difficulty) { conditions.push(`q.difficulty = $${idx}`); params.push(difficulty); idx++; }
    if (search) {
        conditions.push(`q.question_text ILIKE $${idx}`); params.push(`%${search}%`); idx++;
    }

    const where = 'WHERE ' + conditions.join(' AND ');

    try {
        const { rows } = await pool.query(
            `SELECT q.*, COUNT(iq.interview_id)::int AS used_count
               FROM questions q
               LEFT JOIN interview_questions iq ON iq.question_id=q.question_id
               ${where}
              GROUP BY q.question_id
              ORDER BY q.created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, parseInt(size), offset]
        );
        const { rows: cnt } = await pool.query(`SELECT COUNT(*) FROM questions ${where.replaceAll('q.', '')}`, params);
        return res.json({
            items: rows.map(mapQuestion),
            total: parseInt(cnt[0].count, 10),
            page: parseInt(page), size: parseInt(size),
        });
    } catch (err) {
        console.error('[GET /api/questions]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch questions.' });
    }
});

// GET /api/questions/:id
router.get('/:id', ...guard, async (req, res) => {
    try {
        const { rows } = await pool.query('SELECT * FROM questions WHERE question_id=$1', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ detail: 'Question not found.' });
        return res.json(mapQuestion(rows[0]));
    } catch (err) { return res.status(500).json({ detail: 'Server error.' }); }
});

// POST /api/questions
router.post('/', ...guard, async (req, res) => {
    const { question_text, model_answer = '', category = 'General', difficulty = 'MEDIUM', time_limit_secs = 120 } = req.body;
    if (!question_text) return res.status(400).json({ detail: 'question_text is required.' });

    try {
        const { rows } = await pool.query(
            `INSERT INTO questions (question_text, model_answer, category, difficulty, time_limit_secs)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
            [question_text, model_answer, category, difficulty, time_limit_secs]
        );
        return res.status(201).json(mapQuestion(rows[0]));
    } catch (err) {
        console.error('[POST /api/questions]', err.message);
        return res.status(500).json({ detail: 'Failed to create question.' });
    }
});

// PUT /api/questions/:id
router.put('/:id', ...guard, async (req, res) => {
    const { question_text, model_answer, category, difficulty, time_limit_secs } = req.body;
    try {
        const existing = await pool.query('SELECT * FROM questions WHERE question_id=$1', [req.params.id]);
        if (existing.rows.length === 0) return res.status(404).json({ detail: 'Question not found.' });
        const q = existing.rows[0];
        const { rows } = await pool.query(
            `UPDATE questions SET
         question_text=$1, model_answer=$2, category=$3, difficulty=$4, time_limit_secs=$5
       WHERE question_id=$6 RETURNING *`,
            [
                question_text ?? q.question_text,
                model_answer ?? q.model_answer,
                category ?? q.category,
                difficulty ?? q.difficulty,
                time_limit_secs ?? q.time_limit_secs,
                req.params.id,
            ]
        );
        return res.json(mapQuestion(rows[0]));
    } catch (err) { return res.status(500).json({ detail: 'Failed to update question.' }); }
});

// DELETE /api/questions/:id — soft delete
router.delete('/:id', ...guard, async (req, res) => {
    try {
        await pool.query('UPDATE questions SET is_active=FALSE WHERE question_id=$1', [req.params.id]);
        return res.json({ message: 'Question deleted.' });
    } catch (err) { return res.status(500).json({ detail: 'Server error.' }); }
});

// POST /api/questions/bulk-import
router.post('/bulk-import', ...guard, async (req, res) => {
    const questions = req.body;
    if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({ detail: 'Provide an array of questions.' });
    }

    try {
        const inserted = [];
        for (const q of questions) {
            if (!q.question_text) continue;
            const { rows } = await pool.query(
                `INSERT INTO questions (question_text, model_answer, category, difficulty, time_limit_secs)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
                [q.question_text, q.model_answer || '', q.category || 'General', q.difficulty || 'MEDIUM', q.time_limit_secs || 120]
            );
            inserted.push(mapQuestion(rows[0]));
        }
        return res.status(201).json({ imported: inserted.length, questions: inserted });
    } catch (err) {
        console.error('[POST /api/questions/bulk-import]', err.message);
        return res.status(500).json({ detail: 'Bulk import failed.' });
    }
});

export default router;
