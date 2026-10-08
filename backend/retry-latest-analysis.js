/** Retry only the newest completed interview that failed on a legacy rubric. */
import pool from './db/pool.js';
import { runAnalysis } from './utils/analysisRunner.js';

try {
    const requestedId = process.argv[2]?.trim();
    const { rows } = await pool.query(
        `SELECT aj.interview_id
           FROM analysis_jobs aj
           JOIN interviews i ON i.interview_id = aj.interview_id
          WHERE ($1::uuid IS NOT NULL AND aj.interview_id = $1::uuid)
             OR ($1::uuid IS NULL AND aj.status = 'failed'
            AND i.status = 'completed'
            AND (aj.error ILIKE '%reference is grading instructions%'
                 OR aj.error ILIKE '%reference answer is missing%'))
          ORDER BY aj.updated_at DESC
          LIMIT 1`,
        [requestedId || null]
    );
    if (!rows.length) {
        console.log(JSON.stringify({ ok: false, error: 'No matching failed interview found.' }));
    } else {
        const interviewId = rows[0].interview_id;
        const result = await runAnalysis(interviewId);
        console.log(JSON.stringify({ interviewId, ...result }));
    }
} finally {
    await pool.end();
}
