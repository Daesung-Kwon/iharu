import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { activityIconLabel } from './activityIcons';

const SRC = join(__dirname, '..');

function sourceFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
    }
  };
  walk(SRC);
  return out;
}

test('production styles do not raise Android elevation', () => {
  const hits: string[] = [];
  for (const file of sourceFiles()) {
    const text = readFileSync(file, 'utf8');
    if (/elevation:\s*[1-9]/.test(text)) hits.push(relative(SRC, file));
  }
  assert.deepEqual(hits, []);
});

test('type stays at or above 12 and headings are not forced to Android normal', () => {
  const small: string[] = [];
  const thin: string[] = [];
  for (const file of sourceFiles()) {
    const text = readFileSync(file, 'utf8');
    if (/fontSize:\s*(?:[0-9]|1[01])\b/.test(text)) small.push(relative(SRC, file));
    if (text.includes("? 'normal'")) thin.push(relative(SRC, file));
  }
  assert.deepEqual(small, []);
  assert.deepEqual(thin, []);
});

test('icon-only controls do not speak English keys or use the pink wash', () => {
  const form = readFileSync(join(SRC, 'components/ActivityFormModal.tsx'), 'utf8');
  assert.equal(form.includes('accessibilityLabel={key}'), false);
  assert.ok(form.includes('activityIconLabel(key)'));
  assert.equal(activityIconLabel('homework'), '숙제');
  assert.equal(activityIconLabel('reading'), '책 읽기');
  assert.equal(/^[A-Za-z]/.test(activityIconLabel('homework')), false);

  const pink: string[] = [];
  for (const file of sourceFiles()) {
    if (relative(SRC, file) === 'utils/overdueCard.ts') continue;
    if (readFileSync(file, 'utf8').includes('#FFF0F0')) pink.push(relative(SRC, file));
  }
  assert.deepEqual(pink, []);
});

test('the current-time chip does not use the gamepad glyph', () => {
  const icons = readFileSync(join(SRC, 'components/icons/UiIcon.tsx'), 'utf8');
  const play = icons.slice(icons.indexOf("'play-circle'"));
  assert.match(play, /ih-today/);
  assert.equal(play.slice(0, 80).includes('ih-play'), false);
  const item = readFileSync(join(SRC, 'components/TodayScheduleItem.tsx'), 'utf8');
  assert.ok(item.includes('flexShrink: 1'));
  assert.ok(item.includes('minWidth: 0'));
  assert.equal(item.includes("ellipsizeMode=\"tail\"\n            >\n              {formatTime"), false);
});

const SCALE = new Set([0, 2, 4, 8, 12, 16, 20, 24, 32, 48]);
const SPACING = /(?:padding(?:Horizontal|Vertical|Top|Bottom|Left|Right)?|margin(?:Horizontal|Vertical|Top|Bottom|Left|Right)?|gap)\s*:\s*(-?\d+)/g;

test('today, plan, and settings spacing stays on the 4pt scale', () => {
  const files = [
    'screens/TodayScreen.tsx',
    'components/TodayScheduleItem.tsx',
    'components/TodayCollapsingHeader.tsx',
    'components/WeekStrip.tsx',
    'components/WeeklyPromiseCard.tsx',
    'components/HorizontalDatePicker.tsx',
    'screens/PlanScheduleScreen.tsx',
    'components/TimelineViewV2.tsx',
    'components/ScheduleItemCard.tsx',
    'components/DraggableActivityCard.tsx',
    'screens/ProfileScreen.tsx',
  ];
  const hits: string[] = [];
  for (const file of files) {
    const text = readFileSync(join(SRC, file), 'utf8');
    for (const match of text.matchAll(SPACING)) {
      const value = Math.abs(Number(match[1]));
      if (!SCALE.has(value)) hits.push(`${file}: ${match[0]}`);
    }
  }
  assert.deepEqual(hits, []);
  const week = readFileSync(join(SRC, 'components/WeekStrip.tsx'), 'utf8');
  assert.ok(week.includes("backgroundColor: tokens.id === 'kids' ? tokens.bg.canvas : '#FFFFFF'"));
  assert.ok(week.includes('borderColor: tokens.text.primary'));
});
