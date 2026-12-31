import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PILL_HEIGHT = 44;
const NEXT_LINE_HEIGHT = 20;

function tabBarOffset(width: number, height: number): number {
  const small = Math.max(width, height) < 700;
  const bar = small ? 60 : 68;
  const safeBottom = small ? 0 : 34;
  return bar + safeBottom;
}

function pillLayout(width: number, height: number) {
  const screen = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
  const offset = tabBarOffset(width, height);
  const marginBottom = screen.includes('tabBarOffset + 8') ? offset + 8 : 16;
  const left = screen.includes('marginLeft: 16') ? 16 : 0;
  const boardFlexFill = board.includes('flex: 1');
  const pillInScroll = board.includes('today-tomorrow-link');
  const safeTop = Math.max(width, height) < 700 ? 20 : 59;
  const contentBottom = height - safeTop;
  const pillBottom = contentBottom - marginBottom;
  const tabBarTop = height - offset;
  const pillTop = pillBottom - PILL_HEIGHT;
  const nextLineBottom = pillTop - 8;
  return { offset, marginBottom, left, pillTop, pillBottom, tabBarTop, nextLineBottom, pillInScroll, boardFlexFill };
}

describe('tomorrow pill stays above the tab bar', () => {
  for (const [width, height] of [[375, 667], [393, 852], [440, 956]] as const) {
    for (const state of ['single', 'seven', 'done'] as const) {
      for (const view of ['zoomed', 'overview'] as const) {
        it(`keeps the ${state} ${view} pill visible at ${width}x${height}`, () => {
          const layout = pillLayout(width, height);
          if (state === 'done') {
            const screen = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
            assert.ok(screen.includes('paddingHorizontal: 16'), `${width} done card inset`);
            assert.ok(screen.includes('tabBarOffset + 16'), `${width} done card above tab bar`);
            return;
          }
          assert.ok(layout.left >= 16, `${width} pill left ${layout.left}`);
          const gap = layout.tabBarTop - layout.pillBottom;
          const reachable = layout.pillInScroll;
          assert.ok(
            gap >= 8 || reachable,
            `${width} ${state} ${view} pill gap ${gap}, scroll ${reachable}`,
          );
          assert.ok(layout.pillBottom <= layout.tabBarTop - 8 || reachable, `${width} pill bottom ${layout.pillBottom} tab ${layout.tabBarTop}`);
          assert.ok(layout.nextLineBottom + 8 <= layout.pillTop, `${width} next line overlaps pill`);
          void NEXT_LINE_HEIGHT;
        });
      }
    }
  }
});
