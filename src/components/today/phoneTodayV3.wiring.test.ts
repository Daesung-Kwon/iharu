import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

describe('phone Today dial uses the sleep-fold mapping', () => {
  it('wires the phone dial and board to the mapping and drops the arch toggle', () => {
    const dial = readFileSync('src/components/today/PhoneDayDial.tsx', 'utf8');
    const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
    const model = readFileSync('src/utils/phoneTodayV3.ts', 'utf8');
    assert.ok(model.includes('createSleepFoldMapping'));
    assert.ok(model.includes("device: 'phone'"));
    assert.ok(dial.includes('phoneSleepMapping'));
    assert.ok(dial.includes('mapping.angle'));
    assert.ok(dial.includes('mapping.tap'));
    assert.ok(board.includes('<PhoneDayDial'));
    assert.ok(board.includes('<PhoneFocusList'));
    assert.equal(board.includes('TodayArchDial'), false);
    assert.equal(board.includes('크게 보기'), false);
    assert.equal(board.includes('24시간'), false);
    assert.ok(board.includes('지금으로'));
  });
});
