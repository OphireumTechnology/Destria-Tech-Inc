import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyClamScan, scanPortalUpload } from '../src/server/portal/malwareScanner';

test('scanner only releases explicitly clean successful scan results', () => {
  assert.equal(classifyClamScan(0, 'stdin: OK\n').status, 'clean');
  assert.equal(classifyClamScan(1, 'stdin: Fixture FOUND\n').status, 'flagged');
  for (const [code, output] of [[0, ''], [2, 'stdin: OK'], [0, 'stdin: OK\nWARNING: scan skipped'], [null, 'stdin: OK']] as const) {
    assert.equal(classifyClamScan(code, output).status, 'quarantined_unscanned');
  }
});
test('scanner unavailable keeps file quarantined', async () => {
  const before = process.env.PORTAL_CLAMSCAN_PATH;
  delete process.env.PORTAL_CLAMSCAN_PATH;
  try { assert.equal((await scanPortalUpload(Buffer.from('fixture'))).status, 'quarantined_unscanned'); }
  finally { if (before !== undefined) process.env.PORTAL_CLAMSCAN_PATH = before; }
});
