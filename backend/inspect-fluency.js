import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)) });
const { default: pool } = await import('./db/pool.js');

try {
    const config = await pool.query('SELECT analysis_settings FROM ai_config WHERE job_id IS NULL LIMIT 1');
    console.log('Analysis settings:', config.rows[0]?.analysis_settings ?? {});
    const { rows } = await pool.query(`
        SELECT i.interview_id, i.completed_at, aj.status, aj.error,
               s.fluency_score, COUNT(r.response_id)::int AS answers,
               COUNT(*) FILTER (
                   WHERE r.prosody->'diagnostics'->'audio'->'fluency' IS NOT NULL
               )::int AS answers_with_fluency,
               COUNT(*) FILTER (
                   WHERE jsonb_array_length(COALESCE(r.prosody->'speech'->'words', '[]'::jsonb)) >= 2
               )::int AS answers_with_word_timings,
               MIN((r.prosody->'diagnostics'->'audio'->'fluency'->>'score')::numeric) AS min_fluency,
               MAX((r.prosody->'diagnostics'->'audio'->'fluency'->>'score')::numeric) AS max_fluency
          FROM interviews i
     LEFT JOIN analysis_jobs aj ON aj.interview_id = i.interview_id
     LEFT JOIN scores s ON s.interview_id = i.interview_id
     LEFT JOIN responses r ON r.interview_id = i.interview_id
         WHERE i.completed_at IS NOT NULL
      GROUP BY i.interview_id, i.completed_at, aj.status, aj.error, s.fluency_score
      ORDER BY i.completed_at DESC
         LIMIT 10`);
    console.table(rows);
} finally {
    await pool.end();
}
