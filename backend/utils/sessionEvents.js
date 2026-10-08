// Intentionally no scoring, emotion, confidence, or misconduct inference.
export const SESSION_EVENT_KINDS = new Set([
    'session_observation_started', 'session_observation_stopped',
    'page_hidden', 'page_visible', 'fullscreen_entered', 'fullscreen_exited',
    'camera_muted', 'camera_unmuted', 'camera_disconnected',
    'microphone_muted', 'microphone_unmuted', 'microphone_disconnected',
    'camera_disabled', 'camera_enabled', 'microphone_disabled', 'microphone_enabled',
]);
export const MAX_SESSION_EVENTS = 1000;
export const isUuid = value => typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function validateSessionEventBatch(body) {
    if (!body || !isUuid(body.sessionId)) return 'A valid sessionId is required.';
    if (!Array.isArray(body.events) || body.events.length < 1 || body.events.length > 20) {
        return 'Provide between 1 and 20 session events.';
    }
    for (const event of body.events) {
        if (!event || !isUuid(event.eventId) || !SESSION_EVENT_KINDS.has(event.kind)
            || !Number.isInteger(event.elapsedMs) || event.elapsedMs < 0 || event.elapsedMs > 86400000
            || Object.keys(event).some(key => !['eventId', 'kind', 'elapsedMs'].includes(key))) {
            return 'Invalid session event. Only supported observations and elapsed time are accepted.';
        }
    }
    return null;
}

export function mayRecordSessionEvents(interview, user, sessionId) {
    return user.role === 'candidate' && interview.candidate_id === user.userId
        && interview.status === 'in_progress' && interview.session_id === sessionId;
}

// Lock the parent row to serialize writes and enforce the cap under concurrency.
// Retries are idempotent. The browser timestamp is explicitly NOT a server fact.
export async function saveSessionEvents(pool, interviewId, user, body) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT candidate_id, status, session_id FROM interviews WHERE interview_id=$1 FOR UPDATE', [interviewId]);
        if (!rows[0] || !mayRecordSessionEvents(rows[0], user, body.sessionId)) {
            await client.query('ROLLBACK');
            return { status: 403, detail: 'Events require your active interview session.' };
        }
        const { rows: existing } = await client.query('SELECT event_id FROM interview_session_events WHERE interview_id=$1', [interviewId]);
        const ids = new Set(existing.map(row => row.event_id));
        const fresh = [];
        for (const event of body.events) {
            if (!ids.has(event.eventId)) { fresh.push(event); ids.add(event.eventId); }
        }
        if (ids.size > MAX_SESSION_EVENTS) {
            await client.query('ROLLBACK');
            return { status: 409, detail: 'Session event limit reached; interview answers can still be submitted.' };
        }
        for (const event of fresh) {
            await client.query(`INSERT INTO interview_session_events
                (interview_id, event_id, session_id, kind, elapsed_ms) VALUES ($1,$2,$3,$4,$5)
                ON CONFLICT DO NOTHING`, [interviewId, event.eventId, body.sessionId, event.kind, event.elapsedMs]);
        }
        await client.query('COMMIT');
        return { status: 200, accepted: body.events.length };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}
