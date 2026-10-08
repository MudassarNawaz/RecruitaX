import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertAnalysisReady, serviceHealth } from './utils/analysisClient.js';
import { DEFAULT_ANALYSIS_SETTINGS, validateAnalysisSettings } from './utils/analysisSettings.js';
import { defaultInterviewTemplate } from './utils/aiService.js';
import { isGradingInstruction } from './utils/referenceAnswers.js';

const mockFetch = async (implementation, check) => {
    const original = globalThis.fetch;
    globalThis.fetch = implementation;
    try { await check(); } finally { globalThis.fetch = original; }
};
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('admin options accept allowlisted values only', () => {
    assert.equal(validateAnalysisSettings(DEFAULT_ANALYSIS_SETTINGS), null);
    for (const change of [{ speech_model: '/tmp/model' }, { transcription_language: 'bogus' }, { semantic_weight: NaN }, { video_diagnostics: 'false' }, { min_transcript_words: 0 }, { emotion_enabled: true }]) {
        assert.ok(validateAnalysisSettings({ ...DEFAULT_ANALYSIS_SETTINGS, ...change }));
    }
});

test('cleaning templates contain actual relevant example answers, not grader instructions', () => {
    const questions = defaultInterviewTemplate({ title: 'worker', description: 'cleaning and dusting', skills: ['punctual', 'honest'] });
    assert.equal(questions.length, 5);
    for (const item of questions) {
        assert.equal(isGradingInstruction(item.modelAnswer), false);
        assert.ok(item.modelAnswer.length >= 30);
        assert.doesNotMatch(item.questionText, /technical|release|project where you used punctual/i);
    }
    assert.equal(isGradingInstruction('A strong answer breaks the responsibility into steps.'), true);
    const unknown = defaultInterviewTemplate({ title: 'Specialist', description: 'specialist duties' });
    assert.ok(unknown.every(question => question.modelAnswer.length >= 30), 'Every role must receive a complete automatic reference');
    assert.ok(unknown.every(question => !isGradingInstruction(question.modelAnswer)), 'Automatic references must be candidate-voice examples');
    assert.match(unknown[0].modelAnswer, /Specialist/);
});

test('readiness rejects old services and model mismatch when admin settings are supplied', async () => {
    for (const status of [
        { ready: true, scoring_version: 'content-v2', diagnostics_schema: 'recording-v2-fluency' },
        { ready: true, scoring_version: 'content-v2', diagnostics_schema: 'recording-v2-fluency', analysis_options_v1: true, components: { whisper: { model: 'small' } } },
    ]) {
        await mockFetch(async () => json(status), () => assert.rejects(() => assertAnalysisReady(DEFAULT_ANALYSIS_SETTINGS), { code: 'AI_SETTINGS_PENDING' }));
    }
});

test('readiness checks private model endpoint and sends service key without exposing it', async () => {
    const previous = process.env.ANALYSIS_API_KEY;
    process.env.ANALYSIS_API_KEY = 'test-only-service-key';
    try {
        await mockFetch(async (url, options) => {
            assert.ok(url.endsWith('/models/status'));
            assert.equal(options.headers['X-Analysis-Key'], process.env.ANALYSIS_API_KEY);
            return json({ ready: true, scoring_version: 'content-v2', diagnostics_schema: 'recording-v2-fluency' });
        }, async () => assert.equal((await assertAnalysisReady()).ready, true));
    } finally {
        if (previous === undefined) delete process.env.ANALYSIS_API_KEY;
        else process.env.ANALYSIS_API_KEY = previous;
    }
});

for (const [name, implementation, code] of [
    ['connection refused', async () => { throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }); }, 'AI_UNREACHABLE'],
    ['timeout', async () => { throw new DOMException('timed out', 'TimeoutError'); }, 'AI_TIMEOUT'],
    ['timeout reading body', async () => ({ text: async () => { throw new DOMException('timed out', 'TimeoutError'); } }), 'AI_TIMEOUT'],
    ['service key mismatch', async () => json({ detail: 'Unauthorized' }, 401), 'AI_AUTH_FAILED'],
    ['forbidden service key', async () => json({ detail: 'Forbidden' }, 403), 'AI_AUTH_FAILED'],
    ['invalid JSON', async () => new Response('<html>Bad gateway</html>'), 'AI_INVALID_RESPONSE'],
    ['old service', async () => json({ ready: true, scoring_version: 'old' }), 'AI_INCOMPATIBLE'],
    ['missing fluency diagnostics', async () => json({ ready: true, scoring_version: 'content-v2' }), 'AI_INCOMPATIBLE'],
    ['missing model', async () => json({ ready: false, scoring_version: 'content-v2', diagnostics_schema: 'recording-v2-fluency' }), 'AI_NOT_READY'],
    ['empty response', async () => new Response(''), 'AI_INCOMPATIBLE'],
]) {
    test(name + ' produces an actionable service error', async () => {
        await mockFetch(implementation, async () => {
            await assert.rejects(assertAnalysisReady, error => {
                assert.equal(error.code, code);
                assert.equal(error.status, 503);
                assert.equal(error.retryable, false);
                assert.notEqual(error.message, 'fetch failed');
                return true;
            });
        });
    });
}

test('monitor preserves actionable failure information', async () => {
    await mockFetch(async () => { throw new TypeError('fetch failed'); }, async () => {
        const health = await serviceHealth();
        assert.equal(health.online, false);
        assert.match(health.error, /AI service is unreachable/);
    });
});
