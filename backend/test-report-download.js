import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveBlob, readBlobError, reportErrorMessage } from '../frontend/src/utils/reportDownload.ts';

test('download is deferred-cleaned; cleanup errors cannot become a false failure', async () => {
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  let clicked = 0, revoked = 0, cleanup;
  globalThis.window = { URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => { revoked++; throw new Error('cleanup failed'); } },
    setTimeout: (callback, delay) => { assert.equal(delay, 60000); cleanup = callback; } };
  globalThis.document = { createElement: () => ({ style: {}, click: () => clicked++, remove: () => { throw new Error('already removed'); } }), body: { appendChild() {} } };
  try {
    // Export endpoints deliberately use a generic API MIME type so browser
    // download-manager extensions do not intercept the XHR as a second file.
    await saveBlob(new Blob(['%PDF-1.4\nfixture'], { type: 'application/vnd.recruitax.report' }), 'report.pdf');
    assert.equal(clicked, 1); assert.equal(revoked, 0);
    assert.doesNotThrow(() => cleanup()); assert.equal(revoked, 1);
    await assert.rejects(saveBlob(new Blob(), 'report.pdf'), /empty report/);
    await assert.rejects(saveBlob(new Blob(['<html>error</html>']), 'report.pdf'), /valid PDF/);
    await assert.rejects(saveBlob(new Blob(['{"detail":"Access denied"}'], { type: 'application/json' }), 'report.pdf'), /Access denied/);
    assert.equal(clicked, 1);
  } finally { globalThis.window = oldWindow; globalThis.document = oldDocument; }
});

test('download errors distinguish server detail, network failures and local saving', async () => {
  assert.equal(await readBlobError({ detail: 'Invalid date range' }), 'Invalid date range');
  assert.equal(await readBlobError(new Blob(['not-json'])), null);
  assert.equal(await reportErrorMessage({ response: { data: new Blob(['{"detail":"No access"}']) } }), 'No access');
  assert.match(await reportErrorMessage(new Error('Network Error')), /connection interrupted/);
  assert.equal(await reportErrorMessage(new Error('Download blocked')), 'Download blocked');
});
