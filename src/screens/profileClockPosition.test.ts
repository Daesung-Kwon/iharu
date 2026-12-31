import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('settings clock position', () => {
  it('does not render the 시계 위치 item on phone or tablet settings', () => {
    const profile = readFileSync(join(process.cwd(), 'src/screens/ProfileScreen.tsx'), 'utf8');
    assert.equal(profile.includes('시계 위치'), false);
    assert.equal(profile.includes('CLOCK_POSITION_OPTIONS'), false);
    assert.equal(profile.includes('writeClockPosition'), false);
    assert.equal(profile.includes('오른쪽 (기본)'), false);
  });
});
