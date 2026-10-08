import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measureStoredFluency } from './backfill-fluency.js';

test('stored fluency matches fluent and hesitant evidence', () => {
    const fluentWords = Array.from({ length: 10 }, (_, i) => ({ start: i * .35, end: i * .35 + .25 }));
    const fluent = measureStoredFluency({ transcript: 'we delivered the project safely on time with documented test results',
        word_count: 10, words: fluentWords, speech_start: 0, speech_end: 3.4 });
    assert.equal(fluent.score, 100);
    assert.equal(fluent.filler_count, 0);

    const hesitantWords = Array.from({ length: 10 }, (_, i) => ({ start: i * 1.2, end: i * 1.2 + .2 }));
    const hesitant = measureStoredFluency({ transcript: 'um uh basically actually um uh words words words words',
        word_count: 10, words: hesitantWords, speech_start: 0, speech_end: 11 });
    assert.equal(hesitant.score, 0);
    assert.equal(hesitant.filler_count, 6);
});

test('stored fluency marks insufficient evidence unavailable', () => {
    assert.deepEqual(measureStoredFluency({ transcript: 'too short', word_count: 2, words: [] }), {
        available: false, score: null,
        reason: 'At least five detected words with timestamps are required.',
    });
});
