import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sheet = readFileSync(join(process.cwd(), 'src/components/TomorrowSheet.tsx'), 'utf8');
const today = readFileSync(join(process.cwd(), 'src/screens/TodayScreen.tsx'), 'utf8');

describe('tomorrow seal hold to commit', () => {
  it('holds for 600ms with timing, never a spring', () => {
    assert.ok(sheet.includes('const HOLD_TO_SEAL_MS = 600'));
    assert.ok(sheet.includes('Animated.timing(sealGauge'));
    assert.ok(sheet.includes('duration: HOLD_TO_SEAL_MS'));
    assert.equal(sheet.includes('Animated.spring'), false);
    assert.equal(sheet.includes('motionDuration('), false);
  });

  it('keeps a single tap when Reduce Motion or a screen reader is on', () => {
    assert.ok(sheet.includes('AccessibilityInfo.isScreenReaderEnabled()'));
    assert.ok(sheet.includes("'screenReaderChanged'"));
    assert.ok(sheet.includes('const holdToSeal = !reduceMotion && !screenReader'));
    assert.ok(sheet.includes('if (holdToSeal) return;'));
    assert.ok(sheet.includes('finish();'));
  });

  it('starts on press in and cancels on press out, close, or unmount', () => {
    assert.ok(sheet.includes('onPressIn={holdToSeal ? startSealHold : undefined}'));
    assert.ok(sheet.includes('onPressOut={holdToSeal ? endSealHold : undefined}'));
    assert.ok(sheet.includes('sealHoldAnim.current?.stop()'));
    assert.ok(sheet.includes('sealGauge.setValue(0)'));
    assert.ok(sheet.includes('if (!visible || !holdToSeal)'));
  });

  it('seals once per completed hold', () => {
    assert.ok(sheet.includes('sealHoldDone.current'));
    assert.ok(sheet.includes('sealHoldSwallowPress.current'));
    assert.ok(sheet.includes('sealingRef'));
  });

  it('draws a clipped white gauge and adds no forbidden color or haptic', () => {
    assert.ok(sheet.includes("const SEAL_GAUGE_FILL = 'rgba(255,255,255,0.36)'"));
    assert.ok(sheet.includes("overflow: 'hidden'"));
    assert.ok(sheet.includes('testID="tomorrow-seal-gauge"'));
    for (const banned of ['#F0565A', '#FF6B6B', '#D6393E', '#FFEDEA', '#FFF9F0']) {
      assert.equal(sheet.toUpperCase().includes(banned), false, banned);
    }
    assert.equal(sheet.includes('Haptics'), false);
    assert.equal(today.includes('playCompleteFeedback(feedbackForToggle'), true);
    assert.equal(sheet.includes('·'), false);
  });
});
