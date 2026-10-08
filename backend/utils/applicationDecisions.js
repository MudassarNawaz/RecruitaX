import pool from '../db/pool.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Safe to repeat after analysis or retries; an HR decision always wins.
export const markAwaitingReview = (applicationId, db = pool) => db.query(
    `UPDATE applications SET status='under_review', updated_at=NOW()
      WHERE application_id=$1 AND status IN ('pending','interview_scheduled')`,
    [applicationId],
);

/** All hiring decisions go through a recruiter-owned application and one transaction. */
export const recordDecision = async ({ candidateId, jobId, user, status, reason = '' }, db = pool) => {
    if (!['hr_manager', 'admin'].includes(user?.role)) throw fail(403, 'Only HR or an administrator can record a decision.');
    if (!UUID.test(candidateId || '') || !UUID.test(jobId || '')) throw fail(400, 'A valid candidate ID and job_id are required.');
    if (!['selected', 'rejected', 'shortlisted', 'under_review'].includes(status)) throw fail(400, 'Invalid decision.');
    if (typeof reason !== 'string' || reason.length > 2000) throw fail(400, 'Decision notes must be at most 2,000 characters.');
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `SELECT a.*, j.title, j.ai_enabled
               FROM applications a JOIN jobs j ON j.job_id=a.job_id
              WHERE a.candidate_id=$1 AND a.job_id=$2
                AND ($3::uuid IS NULL OR j.hr_id=$3)
              FOR UPDATE OF a`,
            [candidateId, jobId, user.role === 'admin' ? null : user.userId],
        );
        const application = rows[0];
        if (!application) throw fail(404, 'Application not found for your jobs.');
        // A shortlist action must not undo an explicit final decision.
        if (['shortlisted', 'under_review'].includes(status) && ['selected', 'rejected'].includes(application.status)) {
            throw fail(409, 'This application already has a final HR decision. Use Select or Reject to change it.');
        }
        if (['selected', 'shortlisted'].includes(status) && application.ai_enabled) {
            const { rows: interviews } = await client.query(
                `SELECT interview_id FROM interviews
                  WHERE application_id=$1 AND status='completed' LIMIT 1`,
                [application.application_id],
            );
            if (!interviews.length) throw fail(409, 'Review the completed interview before making this decision.');
        }
        const unchanged = application.status === status && application.review_source === 'hr'
            && (application.decision_reason || '') === reason.trim();
        if (!unchanged) {
            await client.query(
                `UPDATE applications SET status=$1, reviewed_by=$2, reviewed_at=NOW(),
                        review_source='hr', decision_reason=$3, updated_at=NOW()
                  WHERE application_id=$4`,
                [status, user.userId, reason.trim() || null, application.application_id],
            );
            await client.query(
                'UPDATE scores SET is_shortlisted=$1 WHERE job_id=$2 AND candidate_id=$3',
                [status === 'shortlisted', jobId, candidateId],
            );
            if (status === 'rejected') {
                await client.query(
                    `UPDATE interviews SET status='cancelled'
                      WHERE application_id=$1 AND status IN ('scheduled','in_progress')`,
                    [application.application_id],
                );
            }
            if (status !== 'under_review') {
                const message = status === 'selected'
                    ? `HR has selected you for ${application.title}.`
                    : status === 'rejected'
                        ? `HR has decided not to take your application for ${application.title} forward.`
                        : `HR has shortlisted your application for ${application.title} for further review.`;
                await client.query(
                    `INSERT INTO notifications (user_id,type,message,action_url)
                     VALUES ($1,'interview_result',$2,'/candidate/applications')`,
                    [candidateId, message + (reason.trim() ? ` Note: ${reason.trim()}` : '')],
                );
            }
        }
        await client.query('COMMIT');
        return { message: `Application ${status.replaceAll('_', ' ')} for ${application.title}.`, job_id: jobId, status };
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        client.release();
    }
};
