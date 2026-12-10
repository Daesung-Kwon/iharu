import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREP_PANEL_OPACITY, prepPanelOpacity } from './prepSheet';

describe('prep host off-screen panel', () => {
  it('hides the panel that is fully off screen so its shadow cannot reach the edge', () => {
    assert.equal(prepPanelOpacity('tomorrow', 0), 1);
    assert.equal(prepPanelOpacity('time', 0), 0);
    assert.equal(prepPanelOpacity('tomorrow', 1), 0);
    assert.equal(prepPanelOpacity('time', 1), 1);
    // Both stay visible while the slide runs.
    assert.equal(prepPanelOpacity('tomorrow', 0.5), 1);
    assert.equal(prepPanelOpacity('time', 0.5), 1);
    const today = readFileSync(join(process.cwd(), 'src/screens/TodayScreen.tsx'), 'utf8');
    assert.ok(today.includes('PREP_PANEL_OPACITY.tomorrow.inputRange'));
    assert.ok(today.includes('PREP_PANEL_OPACITY.time.inputRange'));
    assert.deepEqual(PREP_PANEL_OPACITY.time.outputRange, [0, 1, 1]);
  });
});
