import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sheet = readFileSync(join(__dirname, 'AddActivitySheet.tsx'), 'utf8');
const uiIcon = readFileSync(join(__dirname, 'icons/UiIcon.tsx'), 'utf8');

test('AddActivitySheet stepper values use tabular numbers', () => {
  const value = sheet.split('\n').find(l => /^\s*value:\s*\{/.test(l)) ?? '';
  assert.ok(value.includes("fontVariant: ['tabular-nums']"), value);
});

test('AddActivitySheet hour row spacing stays on the 4pt scale', () => {
  const hourRow = sheet.split('\n').find(l => /^\s*hourRow:\s*\{/.test(l)) ?? '';
  assert.ok(hourRow.includes('gap: 8'), hourRow);
  assert.ok(hourRow.includes('marginTop: 8'), hourRow);
  assert.equal(/\b(gap|marginTop): 6\b/.test(hourRow), false, hourRow);
});

test('AddActivitySheet step buttons announce role and disabled state', () => {
  const start = sheet.indexOf('const Step = ');
  assert.ok(start > 0);
  const step = sheet.slice(start, sheet.indexOf(');', start));
  assert.ok(step.includes('accessibilityRole="button"'), step);
  assert.ok(step.includes('accessibilityState={{ disabled: Boolean(disabled) }}'), step);
});

test('remove icon stays mapped to the minus-circle glyph', () => {
  const line = uiIcon.split('\n').find(l => /^\s*remove:\s*\{/.test(l)) ?? '';
  assert.match(line, /name:\s*'ih-minus-circle'/);
});
