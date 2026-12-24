/**
 * T1-E: responsive tiers, 4pt spacing, iPad 24pt header-to-body, Activity
 * non-collapsing header, and the 2-strike fontWeight token guard.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { getLayoutMetrics, getLayoutTier } from '../hooks/layoutMetrics';
import {
  ACTIVITY_TABLET_HEADER_TOP,
  IPAD_HEADER_TO_BODY,
  PLAN_TABLET_HEADER_TOP,
  SETTINGS_TABLET_SECTION_TOP,
  SETTINGS_TABLET_TITLE_TOP,
  getTabLayoutSpacing,
  onFourPtScale,
  spacingValues,
} from './layoutSpacing';

const SRC = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

const RN_FONT_WEIGHTS = new Set([
  'normal',
  'bold',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
]);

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

function assertScale(width: number, height: number) {
  const spacing = getTabLayoutSpacing(width, height);
  for (const value of spacingValues(spacing)) {
    assert.equal(onFourPtScale(value), true, `${width}x${height} spacing ${value} is off the 4pt scale`);
  }
  return spacing;
}

test('E1 SE 375x667 is phoneSmall and spacing stays on the 4pt scale', () => {
  assert.equal(getLayoutTier(375, 667), 'phoneSmall');
  const layout = getLayoutMetrics(375, 667);
  assert.equal(layout.tier, 'phoneSmall');
  assert.equal(layout.space, 12);
  const spacing = assertScale(375, 667);
  assert.equal(spacing.today.headerTop, 12);
  assert.equal(spacing.today.headerToBody, 12);
  assert.equal(spacing.activities.headerToBody, 12);
});

test('E2 regular phone 390x844 is phoneRegular', () => {
  assert.equal(getLayoutTier(390, 844), 'phoneRegular');
  const layout = getLayoutMetrics(390, 844);
  assert.equal(layout.tier, 'phoneRegular');
  assert.equal(layout.space, 16);
  const spacing = assertScale(390, 844);
  assert.equal(spacing.today.headerTop, 16);
  assert.equal(spacing.today.headerToBody, 16);
  assert.equal(spacing.plan.headerTop, 16);
});

test('E3 iPad portrait and landscape keep tablet tier and 24pt header-to-body on all 4 tabs', () => {
  for (const [w, h] of [[820, 1180], [1180, 820]] as const) {
    assert.equal(getLayoutTier(w, h), 'tablet', `${w}x${h}`);
    const spacing = assertScale(w, h);
    assert.equal(spacing.tier, 'tablet');
    assert.equal(spacing.today.headerToBody, IPAD_HEADER_TO_BODY, `today ${w}x${h}`);
    assert.equal(spacing.plan.headerToBody, IPAD_HEADER_TO_BODY, `plan ${w}x${h}`);
    assert.equal(spacing.activities.headerToBody, IPAD_HEADER_TO_BODY, `activities ${w}x${h}`);
    assert.equal(spacing.settings.headerToBody, SETTINGS_TABLET_SECTION_TOP, `settings ${w}x${h}`);
    assert.equal(spacing.today.headerTop, 12);
    assert.equal(spacing.plan.headerTop, PLAN_TABLET_HEADER_TOP);
    assert.equal(spacing.activities.headerTop, ACTIVITY_TABLET_HEADER_TOP);
    assert.equal(spacing.settings.headerTop, SETTINGS_TABLET_TITLE_TOP);
  }

  const today = read('screens/TodayScreen.tsx');
  assert.ok(today.includes('{ paddingTop: headerMetrics.insetTop + expandedHeight + headerMetrics.listGap },'));

  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes('marginTop: 8'));
  assert.ok(plan.includes('padding: 24'));

  const activities = read('screens/ActivitiesScreen.tsx');
  assert.ok(activities.includes('paddingTop: isCompact ? space : 24,'));
  assert.ok(activities.includes('marginTop: isCompact ? space : 4,'));
  assert.ok(activities.includes('paddingTop: isCompact ? space : 4,'));

  const profile = read('screens/ProfileScreen.tsx');
  assert.ok(profile.includes('sectionTabletTop'));
  assert.ok(profile.includes('sectionTitleTabletTop'));
});

test('E4 split view 567x1024 keeps the existing tablet width rule', () => {
  assert.equal(getLayoutTier(567, 1024), 'tablet');
  const layout = getLayoutMetrics(567, 1024);
  assert.equal(layout.tier, 'tablet');
  assert.equal(layout.isCompact, false);
  const spacing = assertScale(567, 1024);
  assert.equal(spacing.today.headerToBody, IPAD_HEADER_TO_BODY);
  // 1/3 pane stays a phone column.
  assert.equal(getLayoutTier(414, 820), 'phoneRegular');
  assert.equal(getLayoutTier(559, 1024), 'phoneRegular');
});

test('E5 Activity tab keeps the fixed non-collapsing header', () => {
  const activities = read('screens/ActivitiesScreen.tsx');
  assert.ok(activities.includes('does not collapse'));
  assert.equal(activities.includes('useCollapsingHeader'), false);
  assert.equal(activities.includes('CollapsingHeaderBar'), false);
  const headerAt = activities.indexOf('testID="activity-header"');
  const listAt = activities.indexOf('testID="activity-list"');
  assert.ok(headerAt > 0 && listAt > headerAt, 'header stays above the scrolling list');
  assert.ok(activities.includes('The header card stays fixed above the list'));
});

test('2-strike guard: src fontWeight strings stay inside the RN numeric/token set', () => {
  const hits: string[] = [];
  const quoted = /fontWeight:\s*(?:[^,\n}]*?)(['"])([^'"]+)\1/g;
  for (const file of sourceFiles()) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(quoted)) {
      if (!RN_FONT_WEIGHTS.has(match[2])) {
        hits.push(`${relative(SRC, file)}: fontWeight ${match[1]}${match[2]}${match[1]}`);
      }
    }
    for (const match of text.matchAll(/fontWeight:\s*(\d+)\b/g)) {
      if (!RN_FONT_WEIGHTS.has(match[1])) {
        hits.push(`${relative(SRC, file)}: fontWeight ${match[1]}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});
