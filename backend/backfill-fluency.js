/** Backfill fluency from already-stored Whisper evidence without rerunning AI. */
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)) });
const { default: pool } = await import('./db/pool.js');

const FILLERS = ['you know', 'i mean', 'sort of', 'kind of', 'basically',
    'actually', 'literally', 'um', 'uh', 'erm', 'er', 'ah', 'hmm'];
const linearScore = (value, fullUntil, zeroAt) => value <= fullUntil ? 100
    : value >= zeroAt ? 0 : 100 * (zeroAt - value) / (zeroAt - fullUntil);
const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const measureStoredFluency = (speech = {}) => {
    const words = Array.isArray(speech.words) ? speech.words : [];
    const transcript = typeof speech.transcript === 'string' ? speech.transcript : '';
    const wordCount = Number(speech.word_count) || transcript.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount < 5 || words.length < 2) return {
        available: false, score: null,
        reason: 'At least five detected words with timestamps are required.',
    };
    const pauses = words.slice(1).map((word, index) => Math.max(0,
        Number(word.start) - Number(words[index].end))).filter(gap => gap >= 0.5);
    const speechStart = Number(speech.speech_start ?? words[0].start) || 0;
    const speechEnd = Number(speech.speech_end ?? words.at(-1).end) || 0;
    const span = Math.max(0.001, speechEnd - speechStart);
    const pauseRatio = Math.min(1, pauses.reduce((sum, gap) => sum + gap, 0) / span);
    let normalized = ` ${transcript.toLowerCase().replace(/[^a-z\s']/g, ' ').replace(/\s+/g, ' ')} `;
    const fillerDetail = [];
    let fillerCount = 0;
    for (const filler of [...FILLERS].sort((a, b) => b.length - a.length)) {
        const pattern = new RegExp(`(?<!\\w)${escaped(filler)}(?!\\w)`, 'g');
        const count = [...normalized.matchAll(pattern)].length;
        if (count) {
            fillerCount += count;
            fillerDetail.push({ term: filler, count });
            normalized = normalized.replace(pattern, ' ');
        }
    }
    const fillerRate = fillerCount * 100 / wordCount;
    const pauseScore = linearScore(pauseRatio, 0.12, 0.50);
    const fillerScore = linearScore(fillerRate, 2, 12);
    return {
        available: true, score: Math.round((0.6 * pauseScore + 0.4 * fillerScore) * 10) / 10,
        pause_score: Math.round(pauseScore * 10) / 10,
        filler_score: Math.round(fillerScore * 10) / 10,
        pause_ratio: Math.round(pauseRatio * 1000) / 1000,
        filler_count: fillerCount,
        fillers_per_100_words: Math.round(fillerRate * 100) / 100,
        filler_detail: fillerDetail, method: 'pause_filler_heuristic_v1',
        note: 'Descriptive fluency estimate from pauses and filler words; not used in the hiring score.',
    };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(`
            SELECT r.response_id, r.interview_id, r.prosody->'speech' AS speech
              FROM responses r
              JOIN interviews i ON i.interview_id = r.interview_id
             WHERE i.status = 'completed'
               AND r.prosody->'diagnostics'->'audio' IS NOT NULL
               AND r.prosody->'diagnostics'->'audio'->'fluency' IS NULL`);
        const touched = new Set();
        for (const row of rows) {
            const fluency = measureStoredFluency(row.speech ?? {});
            await client.query(`UPDATE responses
                SET prosody = jsonb_set(prosody, '{diagnostics,audio,fluency}', $2::jsonb, true)
                WHERE response_id = $1`, [row.response_id, JSON.stringify(fluency)]);
            touched.add(row.interview_id);
        }
        for (const interviewId of touched) {
            await client.query(`UPDATE scores SET fluency_score = source.average
                FROM (SELECT AVG((r.prosody->'diagnostics'->'audio'->'fluency'->>'score')::numeric) AS average
                        FROM responses r WHERE r.interview_id = $1
                          AND (r.prosody->'diagnostics'->'audio'->'fluency'->>'available')::boolean = true) source
                WHERE scores.interview_id = $1 AND source.average IS NOT NULL`, [interviewId]);
        }
        await client.query('COMMIT');
        console.log(JSON.stringify({ responsesBackfilled: rows.length, interviewsUpdated: touched.size }));
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}
