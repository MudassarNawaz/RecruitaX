// backend/routes/aiConfig.js — AI scoring weights configuration
import { Router } from 'express';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { DEFAULT_ANALYSIS_SETTINGS, validateAnalysisSettings } from '../utils/analysisSettings.js';

const router = Router();

const mapConfig = (c) => ({
    config_id: c.config_id,
    nlp_weight: 100,
    emotion_weight: 0,
    voice_weight: 0,
    scoring_version: 'content-v2',
    shortlist_pct: parseFloat(c.shortlist_pct),
    updated_at: c.updated_at,
    analysis_settings: { ...DEFAULT_ANALYSIS_SETTINGS, ...c.analysis_settings, speech_model: 'base' },
});

// GET /api/ai-config/global
router.get('/global', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query('SELECT * FROM ai_config WHERE job_id IS NULL LIMIT 1');
        if (rows.length === 0) {
            // Auto-create global config
            const { rows: inserted } = await pool.query(
                `INSERT INTO ai_config (nlp_weight, emotion_weight, voice_weight, shortlist_pct)
         VALUES (100,0,0,30) RETURNING *`
            );
            return res.json(mapConfig(inserted[0]));
        }
        return res.json(mapConfig(rows[0]));
    } catch (err) {
        console.error('[GET /api/ai-config/global]', err.message);
        return res.status(500).json({ detail: 'Failed to fetch AI config.' });
    }
});

// PUT /api/ai-config/global
router.put('/global', requireAuth, requireRole('admin'), async (req, res) => {
    const { nlp_weight, emotion_weight, voice_weight, shortlist_pct } = req.body;
    const settings = req.body.analysis_settings;
    if (settings !== undefined) {
        const error = validateAnalysisSettings(settings);
        if (error) return res.status(400).json({ detail: error });
    }

    if (nlp_weight !== 100 || emotion_weight !== 0 || voice_weight !== 0) {
        return res.status(400).json({ detail: 'Recruitment assessment uses content only (100/0/0). Facial and vocal confidence scoring is disabled.' });
    }
    if (!Number.isFinite(shortlist_pct) || shortlist_pct < 1 || shortlist_pct > 100) return res.status(400).json({ detail: 'Suggestion percentage must be between 1 and 100.' });

    const total = parseFloat(nlp_weight) + parseFloat(emotion_weight) + parseFloat(voice_weight);
    if (Math.abs(total - 100) > 0.01) {
        return res.status(400).json({ detail: 'Weights must sum to 100.' });
    }

    try {
        const { rows } = await pool.query(
            `UPDATE ai_config SET
         nlp_weight=$1, emotion_weight=$2, voice_weight=$3,
         shortlist_pct=$4, analysis_settings=COALESCE($5::jsonb, analysis_settings), updated_at=NOW()
       WHERE job_id IS NULL RETURNING *`,
            [nlp_weight, emotion_weight, voice_weight, shortlist_pct || 30, settings ? JSON.stringify(settings) : null]
        );
        if (rows.length === 0) {
            const { rows: ins } = await pool.query(
                `INSERT INTO ai_config (nlp_weight, emotion_weight, voice_weight, shortlist_pct, analysis_settings)
         VALUES ($1,$2,$3,$4,$5::jsonb) RETURNING *`,
                [nlp_weight, emotion_weight, voice_weight, shortlist_pct || 30, JSON.stringify(settings || DEFAULT_ANALYSIS_SETTINGS)]
            );
            return res.json(mapConfig(ins[0]));
        }
        return res.json(mapConfig(rows[0]));
    } catch (err) {
        console.error('[PUT /api/ai-config/global]', err.message);
        return res.status(500).json({ detail: 'Failed to update AI config.' });
    }
});

// GET /api/ai-config/jobs/:jobId — falls back to global
router.get('/jobs/:jobId', requireAuth, async (req, res) => {
    try {
        // Try job-specific first
        const { rows } = await pool.query(
            'SELECT * FROM ai_config WHERE job_id=$1 LIMIT 1', [req.params.jobId]
        );
        if (rows.length > 0) return res.json(mapConfig(rows[0]));

        // Fall back to global
        const { rows: global } = await pool.query('SELECT * FROM ai_config WHERE job_id IS NULL LIMIT 1');
        if (global.length === 0) return res.status(404).json({ detail: 'No AI config found.' });
        return res.json(mapConfig(global[0]));
    } catch (err) {
        return res.status(500).json({ detail: 'Server error.' });
    }
});

export default router;
