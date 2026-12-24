import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HARU_BODY,
  HARU_COLORS,
  HARU_FACES,
  HARU_RAY_INNER_RADIUS,
} from './icons/haruSunGeometry';

const modal = readFileSync(join(__dirname, 'CelebrationModal.tsx'), 'utf8');
const sun = readFileSync(join(__dirname, 'icons/HaruSun.tsx'), 'utf8');
const geometry = readFileSync(join(__dirname, 'icons/haruSunGeometry.ts'), 'utf8');

test('celebration plays a four-beat layered rhythm without a spring', () => {
  assert.ok(modal.includes('sunScale') && modal.includes('sunOpacity'), 'beat 1: sun body');
  assert.ok(modal.includes('raysScale') && modal.includes('raysTurn') && modal.includes('raysOpacity'), 'beat 2: rays bloom');
  assert.ok(modal.includes('faceOpacity') && modal.includes('faceRise'), 'beat 3: face');
  assert.ok(modal.includes('ringProgress'), 'beat 3: ring');
  assert.ok(modal.includes('titleIn') && modal.includes('buttonIn'), 'beat 4: copy and button');
  assert.ok(modal.includes('HaruSunRays') && modal.includes('HaruSunBody') && modal.includes('HaruSunFace'));
  assert.ok(modal.includes('Easing.bezier(0.2, 0, 0, 1)'), 'i하루 enter easing, no overshoot');
  assert.equal(modal.includes('Animated.spring'), false);
  assert.equal(/withRepeat|Animated\.loop/.test(modal), false);
  assert.ok(modal.includes('useNativeDriver: true'));
});

test('celebration rhythm ends within the 400ms motion cap and cleans up', () => {
  assert.ok(/sun:\s*\{\s*delay:\s*0,\s*duration:\s*240\s*\}/.test(modal), 'body ends at 240ms');
  assert.ok(/rays:\s*\{\s*delay:\s*60,\s*duration:\s*280\s*\}/.test(modal), 'rays end at 340ms');
  assert.ok(/face:\s*\{\s*delay:\s*110,\s*duration:\s*200\s*\}/.test(modal), 'face ends at 310ms');
  assert.ok(/delay:\s*80,\s*duration:\s*320/.test(modal), 'ring ends at 400ms');
  assert.ok(/title:\s*\{\s*delay:\s*160,\s*duration:\s*180\s*\}/.test(modal), 'title ends at 340ms');
  assert.ok(/message:\s*\{\s*delay:\s*190,\s*duration:\s*180\s*\}/.test(modal), 'message ends at 370ms');
  assert.ok(/sub:\s*\{\s*delay:\s*220,\s*duration:\s*180\s*\}/.test(modal), 'sub ends at 400ms');
  assert.ok(/button:\s*\{\s*delay:\s*220,\s*duration:\s*180\s*\}/.test(modal), 'button ends at 400ms');
  assert.ok(modal.includes('sequence.stop()'), 'stops animation on close');
  assert.ok(modal.includes('stopAnimation()'), 'stops each value on close');
});

test('celebration shows the final state at once when Reduce Motion is on', () => {
  assert.ok(modal.includes('useReduceMotion'));
  assert.ok(/if \(reduceMotion\) \{\s*showFinal\(\);/.test(modal));
});

test('celebration ring uses the theme ink, never coral', () => {
  assert.ok(modal.includes('useDesignTheme'));
  assert.ok(modal.includes('borderColor: tokens.text.primary'));
  assert.ok(modal.includes('BrandAccent.strong'));
  for (const banned of ['#F0565A', '#D6393E', '#FF6B6B']) {
    assert.equal(modal.toUpperCase().includes(banned), false, banned);
  }
});

test('celebration copy stays unchanged', () => {
  for (const key of ['CELEBRATION_COPY.title', 'CELEBRATION_COPY.message', 'CELEBRATION_COPY.sub', 'CELEBRATION_COPY.confirm']) {
    assert.ok(modal.includes(key), key);
  }
});

test('celebration sun matches the v1.4.1 minimal icon palette and detached rays', () => {
  assert.equal(HARU_COLORS.body, '#F59E0B');
  assert.equal(HARU_COLORS.ray, '#FBBF24');
  assert.equal(HARU_COLORS.ink, '#0F1419');
  assert.ok(HARU_RAY_INNER_RADIUS > HARU_BODY.r);
  const cheer = HARU_FACES.cheer;
  assert.equal(cheer.filter(shape => shape.tag === 'circle').length, 2);
  assert.equal(cheer.some(shape => shape.tag === 'path' && shape.stroke === '#0F1419'), true);
  const dumped = `${geometry}\n${sun}\n${JSON.stringify(HARU_FACES)}`.toUpperCase();
  for (const banned of ['#FFD25E', '#F2A93B', '#FF9B9B', '#FFB547', '#F0565A', '#D6393E', '#FF6B6B']) {
    assert.equal(dumped.includes(banned), false, banned);
  }
});
