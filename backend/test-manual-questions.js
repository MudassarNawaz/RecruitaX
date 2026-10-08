import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normaliseInterviewTemplate } from './routes/jobs.js';
import { interviewTemplateSchema } from '../frontend/src/utils/interviewTemplate.ts';

// The UI keeps an empty internal value after the visible reference field was
// removed; the backend replaces it with a private role-aware reference.
const question = { questionText: 'How would you diagnose a slow SQL query?', modelAnswer: '', difficulty: 'HARD', timeLimitSecs: 150 };

test('one manual question and each difficulty pass frontend and backend validation', () => {
  for (const difficulty of ['EASY', 'MEDIUM', 'HARD']) {
    const questions = [{ ...question, difficulty }];
    assert.equal(interviewTemplateSchema.safeParse(questions).success, true);
    const result = normaliseInterviewTemplate(questions, 'Database engineer');
    assert.equal(result.error, null);
    assert.equal(result.items[0].difficulty, difficulty);
    assert.match(result.items[0].modelAnswer, /slow SQL query/i);
    assert.ok(result.items[0].modelAnswer.length >= 30);
  }
});

test('invalid manual content must not be silently replaced with an automatic draft', () => {
  for (const questions of [[{ ...question, questionText: 'short' }],
    [{ ...question, difficulty: 'IMPOSSIBLE' }], [{ ...question, timeLimitSecs: 59 }],
    [{ ...question, timeLimitSecs: 181 }], [question, question], Array(11).fill(question)]) {
    assert.equal(interviewTemplateSchema.safeParse(questions).success, false);
    assert.ok(normaliseInterviewTemplate(questions, 'Engineer').error);
  }
});
