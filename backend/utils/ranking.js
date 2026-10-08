// Ranking is advisory. Only an explicit HR decision changes application status.
//
// Scores determine ordering; the configured top percentage supplies suggestions
// only. Neither ranking nor suggestions may select, reject or shortlist anyone.
//
// Lives in utils/ rather than a route file so both routes/interviews.js and
// routes/scores.js can use it without importing one router into another.
import pool from '../db/pool.js';

const DEFAULT_SHORTLIST_PCT = 30;

/** Rank every scored candidate for a job, highest final score first. */
export const recalcRanks = async (jobId) => {
    await pool.query(
        `UPDATE scores SET rank = sub.rk
         FROM (
           SELECT score_id,
                  ROW_NUMBER() OVER (ORDER BY final_score DESC, generated_at ASC) AS rk
           FROM scores WHERE job_id = $1
         ) sub
         WHERE scores.score_id = sub.score_id`,
        [jobId]
    );
};

/** The configured shortlist percentage: per-job override, else the global row. */
export const getShortlistPct = async (jobId) => {
    const { rows } = await pool.query(
        `SELECT shortlist_pct FROM ai_config
         WHERE job_id = $1 OR job_id IS NULL
         ORDER BY (job_id = $1) DESC NULLS LAST
         LIMIT 1`,
        [jobId]
    );
    const value = Number.parseFloat(rows[0]?.shortlist_pct);
    if (!Number.isFinite(value) || value <= 0 || value > 100) return DEFAULT_SHORTLIST_PCT;
    return value;
};

/**
 * Return the top N% as advisory suggestions. The legacy function/endpoint name
 * is retained for compatibility; this function performs no database writes.
 */
export const autoShortlist = async (jobId, { pct } = {}) => {
    const percentage = Number.isFinite(pct) && pct > 0 && pct <= 100
        ? pct
        : await getShortlistPct(jobId);

    const { rows } = await pool.query(
        `SELECT s.candidate_id, s.final_score, a.status
           FROM scores s JOIN interviews iv ON iv.interview_id=s.interview_id
           JOIN applications a ON a.application_id=iv.application_id
          WHERE s.job_id=$1 AND a.status NOT IN ('selected','rejected')
          ORDER BY s.final_score DESC, s.generated_at ASC`,
        [jobId],
    );
    const total = rows.length;

    // Recommend at least one candidate — a job with three applicants and a
    // 30% target should still surface the strongest one rather than nobody.
    const take = Math.max(1, Math.ceil(total * (percentage / 100)));

    const recommendations = rows.slice(0, take);
    return { total, shortlisted: rows.filter(row => row.status === 'shortlisted').length,
        pct: percentage, cutoff: recommendations.length ? Number(recommendations.at(-1).final_score) : null,
        recommended: recommendations.length, candidate_ids: recommendations.map(row => row.candidate_id) };
};

export default { recalcRanks, autoShortlist, getShortlistPct };
