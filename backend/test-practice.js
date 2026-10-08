import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createPracticeRouter } from './routes/practice.js';
import { DEFAULT_ANALYSIS_SETTINGS, validateAnalysisSettings } from './utils/analysisSettings.js';

test('practice access, upload validation and private feedback', async () => {
    let calls = 0;
    const app = express();
    app.use('/api/practice', createPracticeRouter({
        authenticate: (req, _res, next) => { req.user = { userId: 'fixture', role: req.headers['x-role'] || 'candidate' }; next(); },
        settings: async () => DEFAULT_ANALYSIS_SETTINGS,
        ready: async () => {},
        analyze: async input => {
            calls++;
            assert.ok(input.modelAnswer.length > 50);
            assert.ok(Buffer.isBuffer(input.recording));
            return { question_score: 65, transcript: 'My answer', diagnostics: { audio: { words_per_minute: 90, pause_count: 2 } } };
        },
    }));
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/practice`;
    try {
        for (const role of ['hr_manager', 'admin']) {
            assert.equal((await fetch(`${base}/questions`, { headers: { 'x-role': role } })).status, 403);
            assert.equal((await fetch(`${base}/evaluate`, { method: 'POST', headers: { 'x-role': role } })).status, 403);
        }
        const questionsResponse = await fetch(`${base}/questions`);
        assert.equal(questionsResponse.headers.get('cache-control'), 'private, no-store');
        const questions = await questionsResponse.json();
        assert.equal(questions.length, 5);
        assert.deepEqual(Object.keys(questions[0]).sort(), ['id', 'text']);
        for (const valid of [false, true]) {
            const form = new FormData();
            form.set('question_id', questions[0].id);
            form.set('recording', new Blob([valid ? Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1]) : 'invalid']), 'answer.webm');
            const response = await fetch(`${base}/evaluate`, { method: 'POST', body: form });
            assert.equal(response.status, valid ? 200 : 400);
            if (valid) {
                const result = await response.json();
                assert.equal(result.score, 65);
                assert.equal(result.pauseCount, 2);
                assert.equal(result.transcript, 'My answer');
                assert.ok(!Object.hasOwn(result, 'interviewId'));
            }
        }
        assert.equal(calls, 1);
        assert.equal((await fetch(`${base}/results`)).status, 404);
        assert.ok(validateAnalysisSettings({ ...DEFAULT_ANALYSIS_SETTINGS, speech_model: 'small' }));
    } finally { await new Promise(resolve => server.close(resolve)); }
});
