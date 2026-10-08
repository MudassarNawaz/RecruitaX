import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAnalysisPending } from '../frontend/src/utils/analysisStatus.ts';

test('queued/running re-analysis keeps polling even with an existing score', () => {
    for (const hasScore of [true, false]) {
        for (const status of ['queued', 'running']) assert.equal(isAnalysisPending(status, hasScore), true);
    }
});

test('terminal runs stop polling, and legacy pending with a score does not loop', () => {
    for (const hasScore of [true, false]) {
        for (const status of ['completed', 'failed', null, undefined]) assert.equal(isAnalysisPending(status, hasScore), false);
    }
    assert.equal(isAnalysisPending('pending', false), true);
    assert.equal(isAnalysisPending('pending', true), false);
});
