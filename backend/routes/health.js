// backend/routes/health.js — System health check endpoint
import { Router } from 'express';
import pool from '../db/pool.js';

const router = Router();
const START_TIME = Date.now();

router.get('/', async (req, res) => {
    let dbStatus = 'connected';
    try {
        await pool.query('SELECT 1');
    } catch {
        dbStatus = 'disconnected';
    }

    const memory = process.memoryUsage();
    return res.json({
        status: dbStatus === 'connected' ? 'healthy' : 'degraded',
        database: dbStatus,
        redis: 'not_configured',
        celery: 'not_configured',
        uptime_seconds: Math.floor((Date.now() - START_TIME) / 1000),
        version: '1.0.0',
        node_version: process.version,
        environment: process.env.NODE_ENV || 'development',
        process_memory_rss_mb: Math.round(memory.rss / 1024 / 1024 * 10) / 10,
        heap_used_mb: Math.round(memory.heapUsed / 1024 / 1024 * 10) / 10,
        timestamp: new Date().toISOString(),
    });
});

export default router;
