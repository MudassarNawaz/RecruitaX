import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRateLimit } from './middleware/rateLimit.js';
import { resolveUpload } from './utils/mediaPaths.js';
import { resolveVideoPath } from './utils/analysisClient.js';

let time = 0;
const limiter = createRateLimit({ limit: 2, windowMs: 1000, maxKeys: 2, now: () => time });
const hit = ip => {
    const result = { code: 200, headers: {}, body: null };
    const res = { status(code) { result.code = code; return this; }, set(key, value) { result.headers[key] = value; return this; }, json(body) { result.body = body; } };
    limiter({ ip }, res, () => {});
    return result;
};
assert.equal(hit('one').code, 200);
assert.equal(hit('one').code, 200);
assert.equal(hit('one').code, 429);
assert.equal(hit('one').headers['Retry-After'], '1');
assert.equal(hit('two').code, 200);
assert.equal(hit('three').code, 503);
time = 1001;
assert.equal(hit('three').code, 200);
assert.equal(hit('one').code, 200);
for (const path of ['/uploads/../.env', '/uploads/resumes/../../.env', 'https://attacker.test/a.webm', '/uploads/responses/.secret']) assert.equal(resolveUpload(path), null);
assert.ok(resolveVideoPath('/uploads/responses/example.webm'));
assert.equal(resolveVideoPath('/uploads/resumes/example.pdf'), null);
const startup = spawnSync(process.execPath, ['server.js'], {
    cwd: new URL('.', import.meta.url), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: '' },
});
assert.equal(startup.status, 1, 'Invalid production security configuration must stop startup');
assert.match(startup.stderr, /JWT_SECRET/);
assert.doesNotMatch(startup.stdout, /backend running/);
console.log('PASS bounded rate limiting, expiration, overload behavior, media paths and fail-closed production startup');
