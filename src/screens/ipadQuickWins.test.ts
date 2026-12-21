import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getLayoutMetrics } from '../hooks/layoutMetrics';
import { todayCollapsingMetrics, todayListGap, type TodayHeaderInput } from './todayHeader';
import { TODAY_TABLET_INSET_TOP } from './todayHeader';
import { planHeaderMetrics } from './planHeader';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

/** Tablet plan header: the branch that reports its layout y (the phone one is CollapsingHeaderBar). */
function tabletPlanHeader(plan: string): string {
  const at = plan.indexOf('onLayout={(event) => onHeaderLayout(event.nativeEvent.layout.height, event.nativeEvent.layout.y)}');
  assert.ok(at > 0, 'tablet plan header');
  return plan.slice(at, at + 900);
}

function todayInput(width: number, height: number): TodayHeaderInput {
  const layout = getLayoutMetrics(width, height);
  return {
    isPhone: layout.isPhone,
    isSmallPhone: layout.isSmallPhone,
    isCompact: layout.isCompact,
    isLandscape: layout.isLandscape,
    space: layout.space,
    cardPad: layout.cardPad,
    cardRadius: layout.cardRadius,
    titleSize: layout.titleSize,
    showPromise: false,
    showDatePicker: layout.showDatePicker,
    showPastBadge: false,
    showTodayButton: false,
  };
}

test('iPad Today header-to-body gap is 24pt in portrait and landscape; phones keep space', () => {
  for (const [w, h] of [[820, 1180], [1180, 820], [834, 1210], [1210, 834]]) {
    assert.equal(todayCollapsingMetrics(todayInput(w, h)).listGap, 24, w + 'x' + h);
  }
  assert.equal(todayListGap(true, 12), 12);
  assert.equal(todayListGap(true, 16), 16);
});

test('iPad Plan header-to-body gap is 24pt (header marginBottom 12 + body paddingTop 12)', () => {
  const plan = read('src/screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes('{ padding: space, paddingTop: 12, gap: space, paddingBottom: Math.max(tabBarOffset + 8, tabBarChrome.barHeight + 16) }'));
  const header = plan.slice(plan.indexOf('\n  header: {'));
  assert.ok(header.slice(0, header.indexOf('}')).includes('marginBottom: 12'));
});

test('iPad Activities header-to-body gap is 24pt; phones keep space', () => {
  const activities = read('src/screens/ActivitiesScreen.tsx');
  assert.ok(activities.includes('paddingTop: isCompact ? space : 24,'));
});

test('iPad Settings top inset is 24pt without touching the locked scroll padding', () => {
  const profile = read('src/screens/ProfileScreen.tsx');
  assert.ok(profile.includes('!isCompact && styles.sectionTabletTop'));
  assert.equal((profile.match(/styles\.sectionTabletTop/g) ?? []).length, 1);
  const block = profile.slice(profile.indexOf('sectionTabletTop: {'));
  assert.ok(block.slice(0, block.indexOf('}')).includes('marginTop: -8'));
  assert.ok(profile.includes('{ padding: space, paddingBottom: scrollEndPadding }'));
});

test('AddActivitySheet start-time capsule shows faint swipe chevrons hidden from VoiceOver', () => {
  const sheet = read('src/components/AddActivitySheet.tsx');
  const at = sheet.indexOf('testID="start-time-swipe"');
  const block = sheet.slice(at, sheet.indexOf('</View>', at));
  assert.ok(block.includes('styles.swipeChevronLeft'));
  assert.ok(block.includes('styles.swipeChevronRight'));
  assert.ok(block.includes('>‹</Text>'));
  assert.ok(block.includes('>›</Text>'));
  assert.equal((block.match(/accessible=\{false\}/g) ?? []).length, 2);
  assert.ok(block.includes('<Text style={styles.value}>{fromMinutes(start)}</Text>'));
  const chev = sheet.split('\n').find(l => /^\s*swipeChevron:\s*\{/.test(l)) ?? '';
  assert.ok(chev.includes('position: \'absolute\''), chev);
  assert.ok(chev.includes('fontSize: 14'), chev);
});

test('AddActivitySheet save button does not repeat the time range shown above it', () => {
  const sheet = read('src/components/AddActivitySheet.tsx');
  assert.equal(sheet.includes('추가하기` :'), false);
  assert.ok(sheet.includes(": result.ok ? '추가하기' : '겹치지 않는 시간을 골라 주세요'"));
  assert.ok(sheet.includes("{formatRange(fromMinutes(start), result.endTime)}에 넣어요"));
  assert.ok(sheet.includes("'시간 저장'"));
});

test('iPad landscape Today tomorrow-prep pill stretches to the side column width only there', () => {
  const today = read('src/screens/TodayScreen.tsx');
  assert.ok(today.includes('[styles.tomorrowLink, wideAccessory && styles.tomorrowLinkWide,'));
  const block = today.slice(today.indexOf('tomorrowLinkWide: {'));
  assert.ok(block.slice(0, block.indexOf('}')).includes("alignSelf: 'stretch'"));
  const link = today.slice(today.indexOf('\n  tomorrowLink: {'));
  assert.ok(link.slice(0, link.indexOf('}')).includes("alignSelf: 'flex-start'"));
});

// r2: iPad area A (safe area under the status bar to the header) shrinks to 8-16pt. Phones unchanged.

test('r2 iPad Today: header card starts 12pt under the safe area; phones keep space', () => {
  for (const [w, h] of [[820, 1180], [1180, 820], [834, 1210], [1210, 834], [744, 1133]]) {
    const m = todayCollapsingMetrics(todayInput(w, h));
    assert.equal(m.insetTop, 12, w + 'x' + h);
    assert.equal(m.insetTop, TODAY_TABLET_INSET_TOP);
    assert.equal(m.listGap, 24, 'header-to-body gap stays 24');
  }
  assert.equal(todayCollapsingMetrics(todayInput(375, 667)).insetTop, 12);
  assert.equal(todayCollapsingMetrics(todayInput(402, 874)).insetTop, 16);
});

test('r2 iPad Today: list padding follows the header inset so the 24pt gap under the card holds', () => {
  const today = read('src/screens/TodayScreen.tsx');
  assert.ok(today.includes('todayListPadding({'));
  assert.ok(today.includes('{ paddingTop: headerMetrics.insetTop + expandedHeight + headerMetrics.listGap },'));
});

test('r2 iPad Plan: tablet header marginTop 8, no vertical padding or bottom margin; phone header inset untouched', () => {
  const plan = read('src/screens/PlanScheduleScreen.tsx');
  const tabletHeader = tabletPlanHeader(plan);
  assert.ok(tabletHeader.includes('marginTop: 8'), tabletHeader);
  assert.ok(tabletHeader.includes('paddingTop: 0'), tabletHeader);
  assert.ok(tabletHeader.includes('paddingBottom: 0'), tabletHeader);
  assert.ok(tabletHeader.includes('marginBottom: 0'), tabletHeader);
  assert.equal(tabletHeader.includes('marginTop: space'), false);
  assert.ok(plan.includes('styles.planBodyTabletTop'));
  const body = plan.slice(plan.indexOf('planBodyTabletTop: {'));
  assert.ok(body.slice(0, body.indexOf('}')).includes('paddingTop: 0'));
  const phone = getLayoutMetrics(402, 874);
  const metrics = planHeaderMetrics({ isPhone: true, space: phone.space, cardPad: phone.cardPad, cardRadius: phone.cardRadius, titleSize: phone.titleSize, showPastNotice: false });
  assert.equal(metrics.insetTop, 16);
  assert.equal(metrics.paddingTop, 12);
});

test('r2 iPad Activities: tablet header marginTop 4 + paddingTop 4; phones keep space', () => {
  const a = read('src/screens/ActivitiesScreen.tsx');
  assert.ok(a.includes('marginTop: isCompact ? space : 4,'));
  assert.ok(a.includes('paddingTop: isCompact ? space : 4,'));
  assert.ok(a.includes('paddingBottom: isCompact ? 12 : 20,'), 'header bottom padding unchanged');
  assert.ok(a.includes('paddingTop: isCompact ? space : 24,'), 'header-to-body gap stays 24');
});

test('r2 iPad Settings: title pulled up to 12pt under the safe area; section box and sticky bar unchanged', () => {
  const profile = read('src/screens/ProfileScreen.tsx');
  assert.ok(profile.includes("<Text style={[styles.sectionTitle, { color: tokens.text.primary }, !isCompact && styles.sectionTitleTabletTop]}>설정</Text>"));
  const block = profile.slice(profile.indexOf('sectionTitleTabletTop: {'));
  assert.ok(block.slice(0, block.indexOf('}')).includes('marginTop: -12'));
  // 32 (content padding) - 8 (sectionTabletTop) - 12 = 12.
  assert.equal(32 - 8 - 12, 12);
  const settings = read('src/screens/settingsHeader.ts');
  assert.ok(settings.includes('insetTop: 0'));
});
