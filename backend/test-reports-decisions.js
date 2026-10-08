// Integration regression: an isolated PostgreSQL schema, real routes, no emails
// or AI calls. Only the generated test schema is dropped at the end.
import assert from 'node:assert/strict';
import { randomUUID, generateKeyPairSync } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import pool from './db/pool.js';
import { CREATE_STATEMENTS, MIGRATION_STATEMENTS } from './db/init.js';
import reports, { fetchReportData, generateCSV, validateReportFilters } from './routes/reports.js';
import hr from './routes/hr.js';
import scores from './routes/scores.js';
import interviews from './routes/interviews.js';
import candidates from './routes/candidates.js';
import auth from './routes/auth.js';
import admin from './routes/admin.js';
import questions from './routes/questions.js';
import aiConfig from './routes/aiConfig.js';
import jobs from './routes/jobs.js';
import { DEFAULT_ANALYSIS_SETTINGS } from './utils/analysisSettings.js';
import media, { servePrivateUpload } from './routes/media.js';
import { UPLOAD_ROOT } from './utils/mediaPaths.js';
import { initializeWebSocket, wsClients } from './utils/websocket.js';
import { WebSocket } from 'ws';
import { aggregateResults, resolveWeights } from './utils/analysisRunner.js';
import { verifyGoogleClaims } from './utils/googleIdentity.js';
import { markAwaitingReview } from './utils/applicationDecisions.js';
import { autoShortlist } from './utils/ranking.js';
import { renderInterviewPDF, renderSummaryPDF } from './utils/reportPdf.js';

const schema = `rx_review_test_${randomUUID().replaceAll('-', '')}`;
assert.match(schema, /^rx_review_test_[a-f0-9]{32}$/);
const connection = await pool.connect();
const originalConnect = pool.connect.bind(pool);
const originalQuery = pool.query.bind(pool);
let server;
let wss;
let mediaFixture;
let created = false;
let checks = 0;
const test = async (name, run) => { await run(); checks++; console.log(`PASS ${name}`); };
try {
    await connection.query(`CREATE SCHEMA ${schema}`);
    created = true;
    await connection.query(`SET search_path TO ${schema}, public`);
    // The real pg Pool permits dashboard Promise.all queries concurrently. This
    // fixture intentionally uses one dedicated connection, so serialize only its
    // pool.query facade and avoid a pg v9 deprecation warning in the test runner.
    let queryChain = Promise.resolve();
    pool.query = (...args) => {
        const result = queryChain.then(() => connection.query(...args));
        queryChain = result.catch(() => {});
        return result;
    };
    pool.connect = async () => ({ query: connection.query.bind(connection), release() {} });
    for (const sql of CREATE_STATEMENTS) await connection.query(sql);
    for (const sql of MIGRATION_STATEMENTS) await connection.query(sql);
    const ids = { hr: randomUUID(), otherHr: randomUUID(), candidate: randomUUID(), otherCandidate: randomUUID(), admin: randomUUID(),
        job: randomUUID(), otherJob: randomUUID(), application: randomUUID(), otherApplication: randomUUID(),
        pendingApplication: randomUUID(), interview: randomUUID(), question: randomUUID() };
    for (const [key, role] of [['hr', 'hr_manager'], ['otherHr', 'hr_manager'], ['candidate', 'candidate'], ['otherCandidate', 'candidate'], ['admin', 'admin']]) {
        await pool.query('INSERT INTO users (user_id,name,email,password_hash,role) VALUES ($1,$2,$3,$4,$5)',
            [ids[key], `Test ${key}`, `${key}@recruitax-test.invalid`, 'not-a-real-password', role]);
    }
    for (const [id, owner, title] of [[ids.job, ids.hr, 'GenAI Engineer'], [ids.otherJob, ids.otherHr, 'Delivery Rider']]) {
        await pool.query('INSERT INTO jobs (job_id,hr_id,title,description,location,type) VALUES ($1,$2,$3,$4,$5,$6)',
            [id, owner, title, 'Test recruitment job with role requirements.', 'Test city', 'Full-time']);
    }
    for (const [id, job, person, status] of [[ids.application, ids.job, ids.candidate, 'interview_scheduled'],
        [ids.otherApplication, ids.otherJob, ids.candidate, 'pending'], [ids.pendingApplication, ids.job, ids.otherCandidate, 'pending']]) {
        await pool.query(`INSERT INTO applications (application_id,job_id,candidate_id,status,applied_at,interview_approved_at)
            VALUES ($1,$2,$3,$4,'2026-09-20T23:30:00Z',CASE WHEN $4='interview_scheduled' THEN NOW() END)`, [id, job, person, status]);
    }
    await pool.query(`INSERT INTO interviews (interview_id,application_id,job_id,candidate_id,status,completed_at)
        VALUES ($1,$2,$3,$4,'completed','2026-09-20T23:59:00Z')`, [ids.interview, ids.application, ids.job, ids.candidate]);
    await pool.query(`INSERT INTO scores (interview_id,candidate_id,job_id,final_score,nlp_score,emotion_score,voice_score)
        VALUES ($1,$2,$3,80,81,70,88)`, [ids.interview, ids.candidate, ids.job]);
    await pool.query(`INSERT INTO questions (question_id,question_text,model_answer) VALUES ($1,$2,$3)`,
        [ids.question, 'Explain retrieval quality evaluation for this role.', 'PRIVATE_RUBRIC_MARKER: Verify recall, faithfulness and end-to-end relevance.']);
    await pool.query('INSERT INTO interview_questions (interview_id,question_id) VALUES ($1,$2)', [ids.interview, ids.question]);
    await pool.query(`INSERT INTO responses (interview_id,question_id,candidate_id,transcript,analysis_status,question_score)
        VALUES ($1,$2,$3,$4,'completed',80)`, [ids.interview, ids.question, ids.candidate, 'I evaluate retrieval using a labelled test set.']);

    process.env.JWT_SECRET ||= randomUUID() + randomUUID();
    const app = express(); app.use(express.json()); app.use('/api/reports', reports); app.use('/api/hr', hr); app.use('/api/candidates', candidates); app.use('/api/auth', auth); app.use('/api/admin', admin); app.use('/api/questions', questions);
    app.use('/api/scores', scores); app.use('/api/interviews', interviews);
    app.use('/api/ai-config', aiConfig); app.use('/api/jobs', jobs);
    app.use('/api/media', media); app.use('/uploads', servePrivateUpload);
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    wss = initializeWebSocket(server);
    const url = `http://127.0.0.1:${server.address().port}`;
    const request = (who, path, method = 'GET', body) => fetch(url + path, { method,
        headers: { Authorization: `Bearer ${jwt.sign({ userId: ids[who], authVersion: 0 }, process.env.JWT_SECRET)}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body) });
    const state = async () => (await pool.query('SELECT * FROM applications WHERE application_id=$1', [ids.application])).rows[0];
    const decision = (who, status, job_id = ids.job) => request(who, `/api/hr/candidates/${ids.candidate}/decision`, 'PATCH', { job_id, status });

    await test('interview start checks HR invitation and AI readiness before changing the session', async () => {
        const originalFetch = globalThis.fetch;
        let probes = 0;
        let ready = false;
        globalThis.fetch = async (target, options) => {
            if (String(target).endsWith('/models/status')) {
                probes++;
                if (!ready) throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
                return new Response(JSON.stringify({ ready: true, scoring_version: 'content-v2', diagnostics_schema: 'recording-v2-fluency', analysis_options_v1: true, components: { whisper: { model: 'base' } } }));
            }
            return originalFetch(target, options);
        };
        try {
            await pool.query("UPDATE interviews SET status='scheduled' WHERE interview_id=$1", [ids.interview]);
            assert.equal((await request('otherCandidate', `/api/interviews/${ids.interview}/start`, 'POST')).status, 409);
            assert.equal(probes, 0);
            const offline = await request('candidate', `/api/interviews/${ids.interview}/start`, 'POST');
            assert.equal(offline.status, 503);
            assert.equal((await offline.json()).code, 'AI_UNREACHABLE');
            const before = (await pool.query('SELECT status,session_id FROM interviews WHERE interview_id=$1', [ids.interview])).rows[0];
            assert.equal(before.status, 'scheduled');
            assert.equal(before.session_id, null);
            ready = true;
            const start = await request('candidate', `/api/interviews/${ids.interview}/start`, 'POST');
            assert.equal(start.status, 200);
            assert.ok((await start.json()).sessionId);
            assert.equal((await state()).status, 'interview_scheduled');
        } finally {
            globalThis.fetch = originalFetch;
            await pool.query("UPDATE interviews SET status='completed',session_id=NULL WHERE interview_id=$1", [ids.interview]);
        }
    });

    await test('session observations are authorized, idempotent, bounded and independent of scores', async () => {
        const sessionId = randomUUID();
        const path = `/api/interviews/${ids.interview}/events`;
        const body = { sessionId, events: [{ eventId: randomUUID(), kind: 'page_hidden', elapsedMs: 1500 }] };
        const originalScore = (await pool.query('SELECT final_score FROM scores WHERE interview_id=$1', [ids.interview])).rows[0].final_score;
        await pool.query("UPDATE interviews SET status='in_progress',session_id=$2 WHERE interview_id=$1", [ids.interview, sessionId]);
        try {
            assert.equal((await fetch(url + path)).status, 401);
            for (const who of ['otherCandidate', 'hr', 'admin']) {
                assert.equal((await request(who, path, 'POST', body)).status, 403);
            }
            assert.equal((await request('candidate', path, 'POST', { ...body, sessionId: randomUUID() })).status, 403);
            assert.equal((await request('candidate', path, 'POST', { ...body, events: [{ ...body.events[0], kind: 'anxious' }] })).status, 400);
            assert.equal((await request('candidate', path, 'POST', body)).status, 200);
            assert.equal((await request('candidate', path, 'POST', body)).status, 200);
            for (const who of ['candidate', 'hr', 'admin']) {
                const response = await request(who, path);
                assert.equal(response.status, 200);
                const events = await response.json();
                assert.equal(events.length, 1);
                assert.equal(events[0].elapsedMs, 1500);
                assert.ok(events[0].receivedAt);
                assert.equal(events[0].session_id, undefined);
            }
            for (const who of ['otherCandidate', 'otherHr']) assert.equal((await request(who, path)).status, 403);
            assert.equal((await request('candidate', '/api/interviews/not-a-uuid/events')).status, 400);
            const missing = await request('candidate', `/api/interviews/${randomUUID()}/events`);
            assert.equal(missing.status, 404);
            await pool.query("UPDATE interviews SET status='completed' WHERE interview_id=$1", [ids.interview]);
            assert.equal((await request('candidate', path, 'POST', body)).status, 403);
            assert.equal((await pool.query('SELECT final_score FROM scores WHERE interview_id=$1', [ids.interview])).rows[0].final_score, originalScore);
            await pool.query('UPDATE scores SET fluency_score=0 WHERE interview_id=$1', [ids.interview]);
            assert.equal((await (await request('candidate', `/api/interviews/${ids.interview}/feedback`)).json()).fluency, 0);
            await pool.query('UPDATE scores SET fluency_score=NULL WHERE interview_id=$1', [ids.interview]);
            assert.equal((await (await request('candidate', `/api/interviews/${ids.interview}/feedback`)).json()).fluency, null);
        } finally {
            await pool.query("UPDATE interviews SET status='completed',session_id=NULL WHERE interview_id=$1", [ids.interview]);
        }
    });

    await test('re-analysis enforces ownership and preserves saved data when AI is offline', async () => {
        const originalFetch = globalThis.fetch;
        let probes = 0;
        globalThis.fetch = async (target, options) => {
            if (String(target).endsWith('/models/status')) { probes++; throw new TypeError('fetch failed'); }
            return originalFetch(target, options);
        };
        try {
            assert.equal((await request('candidate', `/api/interviews/${ids.interview}/reanalyze`, 'POST')).status, 403);
            assert.equal((await request('otherHr', `/api/interviews/${ids.interview}/reanalyze`, 'POST')).status, 403);
            assert.equal(probes, 0);
            const retry = await request('hr', `/api/interviews/${ids.interview}/reanalyze`, 'POST');
            assert.equal(retry.status, 503);
            assert.equal((await retry.json()).code, 'AI_UNREACHABLE');
            const answer = (await pool.query('SELECT analysis_status,transcript,question_score FROM responses WHERE interview_id=$1', [ids.interview])).rows[0];
            assert.equal(answer.analysis_status, 'completed');
            assert.ok(answer.transcript);
            assert.equal(Number(answer.question_score), 80);
            assert.equal((await state()).status, 'interview_scheduled');
            assert.equal((await pool.query('SELECT * FROM analysis_jobs WHERE interview_id=$1', [ids.interview])).rowCount, 0);
        } finally { globalThis.fetch = originalFetch; }
    });

    await test('only admin can save validated analysis controls without changing existing results', async () => {
        const payload = { nlp_weight: 100, emotion_weight: 0, voice_weight: 0, shortlist_pct: 30,
            analysis_settings: { ...DEFAULT_ANALYSIS_SETTINGS, semantic_weight: 85, audio_diagnostics: false } };
        for (const who of ['candidate', 'hr']) assert.equal((await request(who, '/api/ai-config/global', 'PUT', payload)).status, 403);
        const saved = await request('admin', '/api/ai-config/global', 'PUT', payload);
        assert.equal(saved.status, 200);
        assert.deepEqual((await saved.json()).analysis_settings, payload.analysis_settings);
        assert.deepEqual((await (await request('admin', '/api/ai-config/global')).json()).analysis_settings, payload.analysis_settings);
        for (const invalid of [{ speech_model: 'http://attacker/model' }, { semantic_weight: 101 }, { audio_diagnostics: 'true' }, { min_transcript_words: 0 }, { emotion_enabled: true }]) {
            assert.equal((await request('admin', '/api/ai-config/global', 'PUT', { ...payload, analysis_settings: { ...payload.analysis_settings, ...invalid } })).status, 400);
        }
        assert.equal(Number((await pool.query('SELECT final_score FROM scores WHERE interview_id=$1', [ids.interview])).rows[0].final_score), 80);
        await request('admin', '/api/ai-config/global', 'PUT', { ...payload, analysis_settings: DEFAULT_ANALYSIS_SETTINGS });
    });

    await test('candidate cannot download reference answers from the question bank', async () => {
        assert.equal((await request('candidate', '/api/questions')).status, 403);
        assert.equal((await request('candidate', `/api/questions/${ids.question}`)).status, 403);
        assert.equal((await request('admin', `/api/questions/${ids.question}`)).status, 200);
    });

    await test('private media requires scoped expiring tickets and current user access', async () => {
        const file = `${randomUUID()}_security-test.pdf`;
        const mediaPath = `/uploads/resumes/${file}`;
        mediaFixture = path.join(UPLOAD_ROOT, 'resumes', file);
        await mkdir(path.dirname(mediaFixture), { recursive: true });
        await writeFile(mediaFixture, '%PDF-1.4\nSecurity test fixture only.');
        await pool.query('INSERT INTO candidate_profiles (user_id,resume_url) VALUES ($1,$2)', [ids.candidate, mediaPath]);
        assert.equal((await fetch(url + mediaPath)).status, 401);
        for (const who of ['candidate', 'hr', 'admin']) {
            const result = await request(who, '/api/media/access', 'POST', { paths: [mediaPath] });
            assert.equal(result.status, 200);
            const { urls } = await result.json();
            const download = await fetch(url + urls[mediaPath]);
            assert.equal(download.status, 200);
            assert.match(download.headers.get('cache-control'), /no-store/);
            assert.match(await download.text(), /Security test/);
            const partial = await fetch(url + urls[mediaPath], { headers: { Range: 'bytes=0-3' } });
            assert.equal(partial.status, 206);
            assert.equal(await partial.text(), '%PDF');
        }
        // otherHr has an application from this candidate, so is correctly
        // entitled to the CV too. An unrelated candidate has no entitlement.
        const denied = await request('otherCandidate', '/api/media/access', 'POST', { paths: [mediaPath] });
        assert.deepEqual((await denied.json()).urls, {});
        assert.equal((await request('candidate', '/api/media/access', 'POST', { paths: ['/uploads/resumes/../../.env'] })).status, 400);
        const expired = jwt.sign({ purpose: 'media', path: mediaPath, authVersion: 0 }, process.env.JWT_SECRET,
            { subject: ids.candidate, audience: 'recruitax-media', expiresIn: -1 });
        assert.equal((await fetch(`${url}${mediaPath}?ticket=${expired}`)).status, 401);
        const access = await (await request('candidate', '/api/media/access', 'POST', { paths: [mediaPath] })).json();
        await pool.query('UPDATE users SET auth_version=1 WHERE user_id=$1', [ids.candidate]);
        assert.equal((await fetch(url + access.urls[mediaPath])).status, 403);
        await pool.query('UPDATE users SET auth_version=0 WHERE user_id=$1', [ids.candidate]);
    });

    await test('notification sockets authenticate before subscribing and reject other identities', async () => {
        const endpoint = url.replace('http:', 'ws:') + `/ws/notifications/${ids.candidate}`;
        const wrong = new WebSocket(endpoint);
        await once(wrong, 'open');
        assert.equal(wsClients.has(ids.candidate), false);
        const closed = once(wrong, 'close');
        wrong.send(JSON.stringify({ type: 'authenticate', token: jwt.sign({ userId: ids.otherCandidate, authVersion: 0 }, process.env.JWT_SECRET) }));
        assert.equal((await closed)[0], 4401);
        const valid = new WebSocket(endpoint); await once(valid, 'open');
        const ack = once(valid, 'message');
        valid.send(JSON.stringify({ type: 'authenticate', token: jwt.sign({ userId: ids.candidate, authVersion: 0 }, process.env.JWT_SECRET) }));
        assert.equal(JSON.parse((await ack)[0]).type, 'authenticated');
        assert.equal(wsClients.get(ids.candidate).size, 1);
        const finish = once(valid, 'close'); valid.close(); await finish;
    });

    await test('new scoring ignores legacy affect weights and does not label candidate confidence', async () => {
        const weights = await resolveWeights(ids.job);
        assert.deepEqual([weights.nlp, weights.emotion, weights.voice], [100, 0, 0]);
        const aggregate = aggregateResults([{ row: {}, result: { nlp_score: 60, emotion_score: 100, voice_score: 100, question_score: 60,
            diagnostics: { audio: { fluency: { score: 72 } } } } }],
            { nlp: 0, emotion: 50, voice: 50 }, [], 1);
        assert.equal(aggregate.finalScore, 60);
        assert.equal(aggregate.scores.emotion, null);
        assert.equal(aggregate.metrics.confidenceLabel, null);
        assert.equal(aggregate.metrics.fluency, 72);
        assert.equal(aggregate.explainability.scoringVersion, 'content-v2');
        assert.throws(() => aggregateResults([], {}, [], 0), /Incomplete/);
        assert.throws(() => aggregateResults([{ row: {}, result: { nlp_score: null } }], {}, [], 1), /Incomplete/);
        const partialAggregate = aggregateResults(
            [{ row: { question_id: 'q1', question_text: 'Fixture' }, result: { nlp_score: 60, question_score: 60 } }],
            {}, [{ questionId: 'q2', error: 'Missing transcript' }], 2
        );
        assert.equal(partialAggregate.finalScore, 60);
        assert.deepEqual(partialAggregate.explainability.coverage, {
            expected: 2, analysed: 1, failed: 1,
            failures: [{ questionId: 'q2', error: 'Missing transcript' }],
        });
    });

    await test('email verification creates an account only after a valid OTP', async () => {
        const passwordHash = await bcrypt.hash('Verified1Password', 10);
        const otpHash = await bcrypt.hash('123456', 10);
        const selfRegisterAdmin = await request('candidate', '/api/auth/register', 'POST', {
            name: 'Unauthorised Admin', email: 'admin-registration@example.com', password: 'Valid1Password', role: 'admin',
        });
        assert.equal(selfRegisterAdmin.status, 403);
        await pool.query(`INSERT INTO registration_verifications
            (email,name,phone,password_hash,role,otp_hash,otp_expires_at)
            VALUES ('verified@recruitax-test.invalid','Verified Candidate',NULL,$1,'candidate',$2,NOW()+INTERVAL '15 minutes')`, [passwordHash, otpHash]);
        const verify = await request('candidate', '/api/auth/verify-registration', 'POST', { email: 'verified@recruitax-test.invalid', otp: '123456' });
        assert.equal(verify.status, 201);
        const created = await verify.json(); assert.equal(created.user.email, 'verified@recruitax-test.invalid');
        const wrongPassword = await request('candidate', '/api/auth/login', 'POST', { email: 'verified@recruitax-test.invalid', password: 'Wrong9Password', role: 'candidate' });
        assert.equal(wrongPassword.status, 401);
        const wrongRole = await request('candidate', '/api/auth/login', 'POST', { email: 'verified@recruitax-test.invalid', password: 'Verified1Password', role: 'hr_manager' });
        assert.equal(wrongRole.status, 403);
        const login = await request('candidate', '/api/auth/login', 'POST', { email: 'verified@recruitax-test.invalid', password: 'Verified1Password', role: 'candidate' });
        assert.equal(login.status, 200);
        assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM registration_verifications WHERE email='verified@recruitax-test.invalid'" )).rows[0].count, 0);

        const changed = await fetch(url + '/api/auth/change-password', {
            method: 'PUT', headers: { Authorization: `Bearer ${created.access_token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ current_password: 'Verified1Password', new_password: 'Changed2Password' }),
        });
        assert.equal(changed.status, 200);
        assert.equal((await fetch(url + '/api/auth/me', { headers: { Authorization: `Bearer ${created.access_token}` } })).status, 401);
        assert.equal((await request('candidate', '/api/auth/login', 'POST', { email: 'verified@recruitax-test.invalid', password: 'Changed2Password', role: 'candidate' })).status, 200);
    });

    await test('Google verifies signatures and audience, links accounts, and prevents role escalation', async () => {
        const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
        const key = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key' };
        const clientId = 'test-client.apps.googleusercontent.com';
        const token = (claims = {}, options = {}) => jwt.sign({
            sub: 'google-test-user', email: 'google-regression@gmail.com', email_verified: true, name: 'Google Test', ...claims,
        }, privateKey, { algorithm: 'RS256', keyid: key.kid, audience: clientId, issuer: 'https://accounts.google.com', expiresIn: '5m', ...options });
        assert.equal(verifyGoogleClaims(token(), [key], clientId).sub, 'google-test-user');
        assert.throws(() => verifyGoogleClaims(token(), [key], 'another-client'));
        assert.throws(() => verifyGoogleClaims(token({}, { expiresIn: -1 }), [key], clientId));
        assert.throws(() => verifyGoogleClaims(token({}, { issuer: 'https://attacker.invalid' }), [key], clientId));
        assert.throws(() => verifyGoogleClaims(token({ email_verified: false }), [key], clientId));
        assert.throws(() => verifyGoogleClaims(token({ email: 'person@example.com' }), [key], clientId));
        const originalFetch = globalThis.fetch;
        const originalClientId = process.env.GOOGLE_CLIENT_ID;
        process.env.GOOGLE_CLIENT_ID = clientId;
        globalThis.fetch = (resource, options) => resource === 'https://www.googleapis.com/oauth2/v3/certs'
            ? Promise.resolve(new Response(JSON.stringify({ keys: [key] }), { status: 200 }))
            : originalFetch(resource, options);
        try {
            const send = (body) => request('candidate', '/api/auth/google', 'POST', { credential: token(), role: 'candidate', intent: 'register', accept_terms: true, ...body });
            assert.equal((await send({ role: 'admin' })).status, 400);
            assert.equal((await send({ accept_terms: false })).status, 400);
            assert.equal((await send({ credential: 'forged' })).status, 401);
            assert.equal((await send({ intent: 'login' })).status, 400);
            const created = await send({});
            assert.equal(created.status, 200);
            const account = await created.json();
            assert.equal(account.user.role, 'candidate');
            assert.equal((await send({ intent: 'login' })).status, 200);
            assert.equal((await send({ role: 'hr_manager' })).status, 403);
            await pool.query('UPDATE users SET is_active=FALSE WHERE user_id=$1', [account.user.user_id]);
            assert.equal((await send({})).status, 403);
            await pool.query('UPDATE users SET is_active=TRUE,google_sub=NULL WHERE user_id=$1', [account.user.user_id]);
            assert.equal((await send({ intent: 'login' })).status, 200);
            const linked = (await pool.query('SELECT google_sub FROM users WHERE user_id=$1', [account.user.user_id])).rows[0];
            assert.equal(linked.google_sub, 'google-test-user');
            const hrCreated = await send({ role: 'hr_manager', credential: token({ sub: 'google-hr', email: 'google-hr-regression@gmail.com' }) });
            assert.equal(hrCreated.status, 200);
            assert.equal((await hrCreated.json()).user.role, 'hr_manager');
        } finally {
            globalThis.fetch = originalFetch;
            if (originalClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
            else process.env.GOOGLE_CLIENT_ID = originalClientId;
        }
    });

    await test('admin cleanup deletes only generated test-account signatures', async () => {
        const generatedId = randomUUID();
        await pool.query(`INSERT INTO users (user_id,name,email,password_hash,role)
            VALUES ($1,'Test HR Manager','hr_1789288416061@test.com','not-a-real-password','hr_manager')`, [generatedId]);
        const cleaned = await request('admin', '/api/admin/users/cleanup-generated-tests', 'POST', {});
        assert.equal(cleaned.status, 200); assert.equal((await cleaned.json()).removed_users, 1);
        assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM users WHERE user_id=$1', [generatedId])).rows[0].count, 0);
        assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM users WHERE user_id=$1', [ids.hr])).rows[0].count, 1);
    });

    await test('admin metrics, company recruiter count, and question usage are database-backed', async () => {
        const company = randomUUID();
        await pool.query("INSERT INTO companies (company_id,name,status) VALUES ($1,'Metrics Company','pending')", [company]);
        await pool.query('UPDATE jobs SET company_id=$1 WHERE job_id=$2', [company, ids.job]);
        const dashboard = await request('admin', '/api/admin/dashboard');
        assert.equal(dashboard.status, 200);
        const metrics = await dashboard.json();
        assert.ok(Number.isInteger(metrics.interviews_today)); assert.equal(metrics.user_trend.length, 7);
        const companies = await request('admin', '/api/admin/companies');
        const companyRow = (await companies.json()).items.find(item => item.id === company);
        assert.equal(companyRow.hrCount, 1); assert.equal(companyRow.jobsCount, 1);
        const questionList = await request('admin', '/api/questions');
        const questionRow = (await questionList.json()).items.find(item => item.question_id === ids.question);
        assert.equal(questionRow.used_count, 1);
    });

    await test('candidate profile and dashboard expose only stored values', async () => {
        const dashboardResponse = await request('candidate', '/api/candidates/dashboard');
        assert.equal(dashboardResponse.status, 200);
        const dashboard = await dashboardResponse.json();
        assert.equal(dashboard.applications_count, 2);
        assert.equal(dashboard.completed_interviews, 1);
        assert.deepEqual(dashboard.best_score_detail, { final_score: 80, nlp_score: 81, emotion_score: 70, voice_score: 88 });
        const update = await request('candidate', '/api/candidates/profile', 'PUT', {
            name: 'Updated Candidate', phone: '+92 300 1234567', headline: 'AI Engineer',
            bio: 'Stored profile bio.', skills_profile: ['React', 'Node.js'],
        });
        assert.equal(update.status, 200);
        const profile = await update.json();
        assert.equal(profile.name, 'Updated Candidate'); assert.equal(profile.phone, '+92 300 1234567');
        assert.equal(profile.headline, 'AI Engineer'); assert.deepEqual(profile.skills_profile, ['React', 'Node.js']);
    });

    await test('completion awaits HR and recommendation has no status side effects', async () => {
        await markAwaitingReview(ids.application);
        const result = await autoShortlist(ids.job, { pct: 30 });
        assert.equal(result.recommended, 1); assert.equal((await state()).status, 'under_review');
        assert.equal((await pool.query('SELECT is_shortlisted FROM scores')).rows[0].is_shortlisted, false);
    });
    await test('candidate and another recruiter cannot select this application', async () => {
        assert.equal((await decision('candidate', 'selected')).status, 403);
        assert.equal((await decision('otherHr', 'selected')).status, 404);
        assert.equal((await decision('hr', 'selected', undefined)).status, 200);
        const current = await state(); assert.equal(current.status, 'selected'); assert.equal(current.reviewed_by, ids.hr);
        assert.ok(current.reviewed_at); assert.equal(current.review_source, 'hr');
    });
    await test('selection survives ranking, retries, repeated decision and migrations', async () => {
        const before = await state();
        const notifications = (await pool.query('SELECT COUNT(*) FROM notifications')).rows[0].count;
        await markAwaitingReview(ids.application); await autoShortlist(ids.job, { pct: 100 });
        assert.equal((await decision('hr', 'selected')).status, 200);
        for (const sql of MIGRATION_STATEMENTS) await pool.query(sql);
        assert.equal((await state()).status, 'selected'); assert.deepEqual((await state()).reviewed_at, before.reviewed_at);
        assert.equal((await pool.query('SELECT COUNT(*) FROM notifications')).rows[0].count, notifications);
        const res = await request('hr', `/api/hr/candidates/${ids.candidate}/shortlist`, 'PATCH', { job_id: ids.job, is_shortlisted: true });
        assert.equal(res.status, 409);
    });
    await test('HR can reject a completed interview and analysis cannot undo rejection', async () => {
        assert.equal((await decision('hr', 'rejected')).status, 200);
        await markAwaitingReview(ids.application); await autoShortlist(ids.job, { pct: 100 });
        assert.equal((await state()).status, 'rejected');
        assert.equal((await pool.query('SELECT status FROM applications WHERE application_id=$1', [ids.otherApplication])).rows[0].status, 'pending');
        assert.equal((await pool.query('SELECT status FROM interviews WHERE interview_id=$1', [ids.interview])).rows[0].status, 'completed');
    });
    await test('selection requires completed AI interview and explicit job scope', async () => {
        const missing = await request('hr', `/api/hr/candidates/${ids.candidate}/decision`, 'PATCH', { status: 'selected' });
        assert.equal(missing.status, 400);
        const pending = await request('hr', `/api/hr/candidates/${ids.otherCandidate}/decision`, 'PATCH', { status: 'selected', job_id: ids.job });
        assert.equal(pending.status, 409);
    });
    await test('applicant exports include unscored applicants and scope recruiters', async () => {
        const own = await fetchReportData({ type: 'candidates', from: '2026-09-20', to: '2026-09-20' }, { role: 'hr_manager', userId: ids.hr });
        assert.equal(own.rows.length, 2); assert.ok(own.rows.some(row => row.final_score === null));
        const all = await fetchReportData({ type: 'full' }, { role: 'admin', userId: ids.admin }); assert.equal(all.rows.length, 3);
        const iv = await fetchReportData({ type: 'interviews', to: '2026-09-20' }, { role: 'hr_manager', userId: ids.hr }); assert.equal(iv.rows.length, 1);
        assert.equal((await request('hr', '/api/reports/export/csv', 'POST', { job_id: ids.otherJob })).status, 404);
        assert.equal((await request('candidate', '/api/reports/export/pdf', 'POST', {})).status, 403);
        assert.equal((await request('hr', '/api/reports/export/pdf', 'POST', { from: 'invalid' })).status, 400);
        const response = await request('hr', '/api/reports/export/csv', 'POST', { type: 'full' });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('x-report-row-count'), '2');
        assert.equal(response.headers.get('content-type'), 'application/vnd.recruitax.report');
        assert.equal(response.headers.get('content-disposition'), null);
        const csv = await response.text();
        assert.match(csv, /Rejected by HR/);
        assert.match(csv, /Answer content score/);
        assert.doesNotMatch(csv, /Facial signal score|Confident frames|Voice score/);
        const localDate = await fetchReportData({ type: 'candidates', from: '2026-09-21', to: '2026-09-21', timeZone: 'Asia/Karachi' }, { role: 'hr_manager', userId: ids.hr });
        assert.equal(localDate.rows.length, 2);
    });
    await test('date validation, CSV escaping and empty reports', async () => {
        for (const payload of [{ from: '2026-02-30' }, { from: '2026-09-21', to: '2026-09-20' }, { type: 'unknown' }, { timeZone: 'Not/A_Real_Time_Zone' }]) {
            assert.throws(() => validateReportFilters(payload), { status: 400 });
        }
        assert.match(generateCSV([{ candidate_name: '=HYPERLINK("bad")' }]), /'=HYPERLINK/);
        assert.match(generateCSV([{ candidate_name: 'Name,"quoted"' }]), /Name,""quoted""/);
        const empty = await request('hr', '/api/reports/export/pdf', 'POST', { from: '2099-01-01' });
        assert.equal(empty.status, 200); assert.equal(Buffer.from(await empty.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
    });
    const artifactDir = new URL('../.artifacts/reports/', import.meta.url); await mkdir(artifactDir, { recursive: true });
    await test('candidate, owner and admin access only authorized interview reports', async () => {
        for (const who of ['candidate', 'hr', 'admin']) {
            const response = await request(who, `/api/reports/interview/${ids.interview}/pdf`);
            assert.equal(response.status, 200); const pdf = Buffer.from(await response.arrayBuffer());
            assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); await writeFile(new URL(`${who}-report.pdf`, artifactDir), pdf);
        }
        for (const who of ['otherHr', 'otherCandidate']) assert.equal((await request(who, `/api/reports/interview/${ids.interview}/pdf`)).status, 403);
        const candidate = await request('candidate', `/api/interviews/${ids.interview}/feedback`);
        assert.equal(candidate.status, 200); const feedback = await candidate.json();
        assert.equal(feedback.applicationStatus, 'rejected'); assert.equal(feedback.questionBreakdown[0].modelAnswer, undefined);
        const owner = await request('hr', `/api/interviews/${ids.interview}/responses`);
        assert.match((await owner.json())[0].modelAnswer, /PRIVATE_RUBRIC_MARKER/);
    });
    await test('legacy automatic shortlist cleared; documented manual shortlist preserved', async () => {
        await pool.query("UPDATE applications SET status='shortlisted', review_source=NULL WHERE application_id=$1", [ids.pendingApplication]);
        await pool.query("UPDATE applications SET status='shortlisted', review_source=NULL WHERE application_id=$1", [ids.application]);
        await pool.query("INSERT INTO notifications (user_id,type,message) VALUES ($1,'shortlisted',$2)", [ids.candidate, 'Congratulations! You have been shortlisted for GenAI Engineer.']);
        for (const sql of MIGRATION_STATEMENTS) await pool.query(sql);
        assert.equal((await state()).status, 'shortlisted'); assert.equal((await state()).review_source, 'legacy_hr');
        assert.equal((await pool.query('SELECT status FROM applications WHERE application_id=$1', [ids.pendingApplication])).rows[0].status, 'under_review');
    });
    await test('generate long transcripts and multipage table fixtures', async () => {
        const feedback = { candidate_name: 'Layout Test Candidate', job_title: 'Senior Engineer with a long role title for wrapping verification',
            interview_id: ids.interview, application_status: 'under_review', final_score: 71.7, nlp_score: 71,
            emotion_score: null, voice_score: 74, ai_summary: 'SUMMARY_START ' + 'A measured summary with long paragraphs and evidence. '.repeat(100) + ' SUMMARY_END' };
        const answers = Array.from({ length: 7 }, (_, i) => ({ question_text: `Question ${i + 1}: ${'Explain a long technical scenario and its trade-offs. '.repeat(8)}`,
            transcript: `ANSWER_${i + 1}_START ` + 'A response containing detailed evidence and measurements. '.repeat(80) + ` ANSWER_${i + 1}_END`,
            model_answer: 'PRIVATE_RUBRIC_MARKER', analysis_status: 'completed', question_score: 75 }));
        await writeFile(new URL('long-candidate.pdf', artifactDir), await renderInterviewPDF(feedback, answers, 'candidate'));
        const rows = Array.from({ length: 85 }, (_, i) => ({ candidate_name: `Candidate ${i + 1} with multiple names`,
            job_id: ids.job, job_title: feedback.job_title, application_status: i % 2 ? 'selected' : 'under_review',
            final_score: 80, nlp_score: 81, emotion_score: null, voice_score: 78, rank: i + 1 }));
        for (const type of ['candidates', 'interviews', 'shortlisted', 'full']) {
            await writeFile(new URL(`${type}-summary.pdf`, artifactDir), await renderSummaryPDF(rows, { title: `${type} layout test`, role: 'hr_manager', type }));
        }
    });
    console.log(`All ${checks} integration checks passed. PDF fixtures: .artifacts/reports`);
} finally {
    if (wss) { for (const socket of wss.clients) socket.terminate(); await new Promise(resolve => wss.close(resolve)); }
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    if (mediaFixture) await unlink(mediaFixture).catch(() => {});
    pool.query = originalQuery; pool.connect = originalConnect;
    await connection.query('ROLLBACK').catch(() => {});
    await connection.query('SET search_path TO public');
    if (created) await connection.query(`DROP SCHEMA ${schema} CASCADE`);
    connection.release(); await pool.end();
}
