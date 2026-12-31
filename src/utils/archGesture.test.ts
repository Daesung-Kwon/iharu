import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ARCH_PAN_MIN_DX, shouldClaimArchPan } from './archGesture';

describe('shouldClaimArchPan gesture conflict guard', () => {
  it('does not claim a vertical swipe', () => {
    assert.equal(shouldClaimArchPan(0, 20), false);
    assert.equal(shouldClaimArchPan(4, -24), false);
    assert.equal(shouldClaimArchPan(-9, 15), false);
  });

  it('claims a predominantly horizontal swipe at or above 8pt', () => {
    assert.equal(ARCH_PAN_MIN_DX, 8);
    assert.equal(shouldClaimArchPan(8, 0), true);
    assert.equal(shouldClaimArchPan(-12, 3), true);
    assert.equal(shouldClaimArchPan(20, -19), true);
  });

  it('does not claim movement under 8pt', () => {
    assert.equal(shouldClaimArchPan(0, 0), false);
    assert.equal(shouldClaimArchPan(7.9, 0), false);
    assert.equal(shouldClaimArchPan(-7, 2), false);
  });

  it('does not claim a diagonal swipe where |dx| === |dy|', () => {
    assert.equal(shouldClaimArchPan(8, 8), false);
    assert.equal(shouldClaimArchPan(-12, 12), false);
    assert.equal(shouldClaimArchPan(15, -15), false);
  });
});
