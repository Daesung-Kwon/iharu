import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyLedger, subscribeLedger } from './ledgerQueue';

test('subscribeLedger fires once per notify', () => {
  let calls = 0;
  const stop = subscribeLedger(() => { calls += 1; });
  try {
    notifyLedger();
    notifyLedger();
    assert.equal(calls, 2);
  } finally {
    stop();
  }
});
