import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  IH_ICON_INK,
  IH_ICON_NAMES,
  IH_ICONS,
  IhIconNode,
  resolveIhIconName,
} from './ihIconPaths';
import {
  CELEBRATION_MOOD,
  HARU_BODY,
  HARU_COLORS,
  HARU_FACES,
  HARU_MOODS,
  HARU_RAY,
  HARU_RAY_INNER_RADIUS,
} from './haruSunGeometry';
import { CELEBRATION_COPY, CELEBRATION_MASCOT_SIZE } from '../../constants/celebration';
import { SETTINGS_ROW_ICONS, TabIcons } from '../../constants/systemIcons';

const SVG_DIR = join(__dirname, '../../../assets/icons/ih');

function pathData(nodes: IhIconNode[]): string[] {
  const found: string[] = [];
  const walk = (list: IhIconNode[]) => {
    for (const node of list) {
      if (node.tag === 'path' && node.attrs.d) found.push(node.attrs.d);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return found;
}

function mentionsCurrentColor(nodes: IhIconNode[]): boolean {
  return JSON.stringify(nodes).includes('currentColor');
}

test('the icon module covers every shipped svg', () => {
  const files = readdirSync(SVG_DIR).filter(name => name.endsWith('.svg')).sort();
  const fromModule = IH_ICON_NAMES.map(name => `${name}.svg`).sort();
  assert.equal(files.length, 60);
  assert.equal(IH_ICON_NAMES.length, 60);
  assert.deepEqual(files, fromModule);
});

test('generated paths match the raw svg files and keep currentColor ink', () => {
  assert.equal(IH_ICON_INK, '#0F1419');
  for (const name of IH_ICON_NAMES) {
    const svg = readFileSync(join(SVG_DIR, `${name}.svg`), 'utf8');
    assert.equal(mentionsCurrentColor(IH_ICONS[name]), true, name);
    assert.match(svg, /currentColor/);
    assert.match(svg, /viewBox="0 0 24 24"/);
    for (const d of pathData(IH_ICONS[name])) {
      assert.equal(svg.includes(d), true, `${name} ${d}`);
    }
  }
});

test('icon names resolve with or without the ih- prefix', () => {
  assert.equal(resolveIhIconName('ih-homework'), 'ih-homework');
  assert.equal(resolveIhIconName('homework'), 'ih-homework');
  assert.equal(resolveIhIconName('  ih-pin  '), 'ih-pin');
  assert.equal(resolveIhIconName('nope'), null);
  assert.equal(resolveIhIconName(''), null);
  assert.equal(resolveIhIconName(null), null);
});

test('tabs and the 14 settings rows use real ih icons', () => {
  assert.equal(SETTINGS_ROW_ICONS.length, 14);
  assert.equal(new Set(SETTINGS_ROW_ICONS).size, 14);
  for (const name of SETTINGS_ROW_ICONS) {
    assert.equal(resolveIhIconName(name), name);
  }
  for (const pair of Object.values(TabIcons)) {
    assert.equal(resolveIhIconName(pair.outline), pair.outline);
    assert.equal(resolveIhIconName(pair.fill), pair.fill);
    assert.equal(pair.fill, `${pair.outline}-fill`);
  }
});

test('하루 해님 cheer face keeps the locked colors and smile', () => {
  assert.equal(HARU_COLORS.body, '#F59E0B');
  assert.equal(HARU_COLORS.ray, '#FBBF24');
  assert.equal(HARU_COLORS.ink, '#0F1419');
  assert.equal('outline' in HARU_COLORS, false);
  assert.equal('cheek' in HARU_COLORS, false);
  assert.equal(HARU_BODY.r, 26.65);
  assert.equal('strokeWidth' in HARU_BODY, false);
  assert.deepEqual([...HARU_RAY.angles], [0, 45, 90, 135, 180, 225, 270, 315]);
  assert.ok(HARU_RAY_INNER_RADIUS > HARU_BODY.r, 'rays stay detached from the body');
  assert.equal(CELEBRATION_MOOD, 'cheer');
  assert.deepEqual([...HARU_MOODS], ['happy', 'cheer', 'support', 'sleepy', 'surprise']);

  const dumped = JSON.stringify({ HARU_COLORS, HARU_FACES });
  for (const banned of ['#FFD25E', '#F2A93B', '#FF9B9B', '#FFB547', '#2D3436', '#F0565A', '#D6393E', '#FF6B6B']) {
    assert.equal(dumped.toUpperCase().includes(banned), false, banned);
  }

  for (const mood of ['happy', 'cheer'] as const) {
    const face = HARU_FACES[mood];
    const eyes = face.filter(shape => shape.tag === 'circle');
    assert.equal(eyes.length, 2, mood);
    for (const eye of eyes) {
      if (eye.tag !== 'circle') continue;
      assert.equal(eye.fill, '#0F1419');
    }
    const mouth = face.find(shape => shape.tag === 'path');
    assert.ok(mouth && mouth.tag === 'path');
    assert.equal(mouth.stroke, '#0F1419');
    assert.equal(mouth.fill, 'none');
    assert.equal(mouth.d, 'M56.5 68Q64 75.125 71.375 68');
  }

  const painter = readFileSync(join(__dirname, 'HaruSun.tsx'), 'utf8');
  assert.ok(painter.includes('HaruSunRays'));
  assert.ok(painter.includes('HaruSunBody'));
  assert.ok(painter.includes('HaruSunFace'));
  assert.ok(painter.includes('strokeLinecap="round"'));
  assert.equal(painter.includes('HARU_COLORS.outline'), false);
  assert.equal(painter.includes('#FF9B9B'), false);
});

test('celebration copy has no emoji and the mascot is about 120pt', () => {
  assert.equal(CELEBRATION_MASCOT_SIZE, 120);
  const text = Object.values(CELEBRATION_COPY).join('\n');
  assert.equal(text.includes('🎉'), false);
  assert.equal(text.includes('💪'), false);
  assert.equal(CELEBRATION_COPY.title, '완벽해요');
  assert.equal(CELEBRATION_COPY.message, '오늘의 모든 일정을 완료했어요');
  assert.equal(CELEBRATION_COPY.sub, '정말 수고했어요. 내일도 함께해요');
});
