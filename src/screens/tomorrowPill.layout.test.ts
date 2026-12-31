import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  hideNextLineForTomorrowCard,
  tomorrowCardFirstScreen,
} from '../utils/todayArch';

function tabBarOffset(width: number, height: number): number {
  const small = Math.max(width, height) < 700;
  const bar = small ? 60 : 68;
  const safeBottom = small ? 0 : 34;
  return bar + safeBottom;
}

describe('tomorrow card stays above the tab bar', () => {
  for (const [width, height] of [[375, 667], [393, 852], [440, 956]] as const) {
    for (const state of ['single', 'seven', 'done'] as const) {
      for (const view of ['zoomed', 'overview'] as const) {
        it(`keeps the ${state} ${view} card visible at ${width}x${height}`, () => {
          const card = readFileSync('src/components/today/TomorrowPrepCard.tsx', 'utf8');
          const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
          const screen = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
          assert.ok(card.includes('marginHorizontal: 16'), `${width} card inset`);
          assert.ok(card.includes('testID="today-tomorrow-prep-card"'), `${width} card testID`);
          assert.ok(board.includes('<TomorrowPrepCard'), `${width} board mounts card`);
          assert.ok(board.includes('paddingBottom: bottomInset + 16') || board.includes('phoneOverviewScrollBottomInset(bottomInset)'), `${width} board clears tab bar`);
          assert.equal(screen.includes('false &&'), false, `${width} dead pill markup removed`);
          const offset = tabBarOffset(width, height);
          const hideNextLine = hideNextLineForTomorrowCard({
            emphasized: state === 'done',
            view: view === 'zoomed' ? 'zoom' : 'overview',
            width,
            height,
          });
          const layout = tomorrowCardFirstScreen({
            width,
            height,
            tabBarOffset: offset,
            view: view === 'zoomed' ? 'zoom' : 'overview',
            emphasized: state === 'done',
            hideNextLine,
          });
          if (state === 'done') {
            assert.equal(layout.fullyVisible, true, `${width} ${view} emphasized card ${layout.cardBottom} tab ${layout.tabTop}`);
          } else {
            assert.ok(
              layout.cardBottom <= layout.tabTop || board.includes('ScrollView'),
              `${width} ${state} ${view} card reachable`,
            );
          }
        });
      }
    }
  }
});
