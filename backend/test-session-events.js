import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { validateSessionEventBatch, mayRecordSessionEvents, saveSessionEvents } from './utils/sessionEvents.js';
import { aggregateResults } from './utils/analysisRunner.js';

const candidate = { role: 'candidate', userId: randomUUID() };
const sessionId = randomUUID();
const interview = { candidate_id: candidate.userId, status: 'in_progress', session_id: sessionId };
const event = () => ({ eventId: randomUUID(), kind: 'page_hidden', elapsedMs: 1000 });

test('accepts bounded observations, rejects malformed or inferential payloads', () => {
    assert.equal(validateSessionEventBatch({ sessionId, events: [event()] }), null);
    for (const body of [null, {}, { sessionId, events: [] },
        { sessionId, events: Array.from({ length: 21 }, event) },
        ...[{ kind: 'low_confidence' }, { elapsedMs: -1 }, { elapsedMs: '1' },
            { elapsedMs: 86400001 }, { elapsedMs: NaN }, { eventId: 'invalid' }, { url: 'private-tab-content' }]
            .map(change => ({ sessionId, events: [{ ...event(), ...change }] }))]) {
        assert.ok(validateSessionEventBatch(body));
    }
});

test('only the owning candidate may record in their active session', () => {
    assert.equal(mayRecordSessionEvents(interview, candidate, sessionId), true);
    for (const [row, user, token] of [
        [interview, { ...candidate, userId: randomUUID() }, sessionId],
        [interview, { ...candidate, role: 'admin' }, sessionId],
        [interview, { ...candidate, role: 'hr_manager' }, sessionId],
        [interview, candidate, randomUUID()],
        ...['completed', 'scheduled', 'cancelled'].map(status => [{ ...interview, status }, candidate, sessionId]),
    ]) assert.equal(mayRecordSessionEvents(row, user, token), false);
});

function fakePool(row = interview, existing = [], failInsert = false) {
    const calls = [];
    const inserted = [];
    const client = {
        query: async (sql, args) => {
            calls.push(sql);
            if (sql.includes('FROM interviews')) return { rows: row ? [row] : [] };
            if (sql.startsWith('SELECT event_id')) return { rows: existing };
            if (sql.startsWith('INSERT')) {
                if (failInsert) throw new Error('database unavailable');
                inserted.push(args);
            }
            return { rows: [] };
        },
        release: () => calls.push('RELEASE'),
    };
    return { connect: async () => client, calls, inserted };
}

test('event retries and duplicates do not insert twice', async () => {
    const first = event(), second = event();
    const pool = fakePool(interview, [{ event_id: first.eventId }]);
    const result = await saveSessionEvents(pool, randomUUID(), candidate, { sessionId, events: [first, second, second] });
    assert.equal(result.status, 200);
    assert.equal(pool.inserted.length, 1);
    assert.ok(pool.calls[1].includes('FOR UPDATE'));
    assert.deepEqual(pool.calls.slice(-2), ['COMMIT', 'RELEASE']);
});

test('wrong owner/session and event cap cannot write', async () => {
    for (const row of [null, { ...interview, status: 'completed' }, { ...interview, candidate_id: randomUUID() }]) {
        const pool = fakePool(row);
        assert.equal((await saveSessionEvents(pool, randomUUID(), candidate, { sessionId, events: [event()] })).status, 403);
        assert.equal(pool.inserted.length, 0);
        assert.deepEqual(pool.calls.slice(-2), ['ROLLBACK', 'RELEASE']);
    }
    const pool = fakePool(interview, Array.from({ length: 1000 }, () => ({ event_id: randomUUID() })));
    assert.equal((await saveSessionEvents(pool, randomUUID(), candidate, { sessionId, events: [event()] })).status, 409);
    assert.equal(pool.inserted.length, 0);
});

test('database failure rolls back and releases the connection', async () => {
    const pool = fakePool(interview, [], true);
    await assert.rejects(saveSessionEvents(pool, randomUUID(), candidate, { sessionId, events: [event()] }));
    assert.deepEqual(pool.calls.slice(-2), ['ROLLBACK', 'RELEASE']);
});

test('content score ignores session events and audio/video diagnostic values', () => {
    const score = diagnostic => aggregateResults([{ row: {}, result: {
        nlp_score: 70, emotion_score: diagnostic, voice_score: diagnostic,
        session_events: [event()], diagnostics: { audio: { fluency: { score: diagnostic } } },
    } }], { nlp: 50, emotion: 25, voice: 25 }, [], 1);
    assert.equal(score(0).finalScore, score(100).finalScore);
    assert.equal(score(0).finalScore, 70);
    assert.equal(score(0).metrics.fluency, 0);
});
