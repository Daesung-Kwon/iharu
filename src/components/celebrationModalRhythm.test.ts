import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const modal = readFileSync(join(__dirname, 'CelebrationModal.tsx'), 'utf8');

test('celebration plays a three-beat rhythm without a spring', () => {
  assert.ok(modal.includes('sunScale'), 'beat 1: sun scale');
  assert.ok(modal.includes('ringProgress'), 'beat 2: ring');
  assert.ok(modal.includes('titleIn') && modal.includes('buttonIn'), 'beat 3: copy and button');
  assert.ok(modal.includes('Easing.out(Easing.cubic)'), 'ease-out, no overshoot');
  assert.equal(modal.includes('Animated.spring'), false);
  assert.equal(/withRepeat|Animated\.loop/.test(modal), false);
});

test('celebration rhythm ends within the 400ms motion cap and cleans up', () => {
  assert.ok(/delay:\s*80,\s*duration:\s*320/.test(modal), 'ring ends at 400ms');
  assert.ok(modal.includes('sequence.stop()'), 'stops animation on close');
});

test('celebration shows the final state at once when Reduce Motion is on', () => {
  assert.ok(modal.includes('useReduceMotion'));
  assert.ok(/if \(reduceMotion\) \{\s*showFinal\(\);/.test(modal));
});

test('celebration ring uses the theme ink, never coral', () => {
  assert.ok(modal.includes('useDesignTheme'));
  assert.ok(modal.includes('borderColor: tokens.text.primary'));
  for (const banned of ['#F0565A', '#D6393E', '#FF6B6B']) {
    assert.equal(modal.toUpperCase().includes(banned), false, banned);
  }
});

test('celebration copy stays unchanged', () => {
  for (const key of ['CELEBRATION_COPY.title', 'CELEBRATION_COPY.message', 'CELEBRATION_COPY.sub', 'CELEBRATION_COPY.confirm']) {
    assert.ok(modal.includes(key), key);
  }
});
