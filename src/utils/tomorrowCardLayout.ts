/**
 * Tomorrow-card helpers kept after the phone arch dial was removed.
 */

import { overviewClockSize, phoneClockViewSize } from './todayDial';

export const TOMORROW_CARD_HEIGHT = 84;
export const TOMORROW_CARD_SURFACE = '#F7F9F9';
export const TOMORROW_CARD_EMPHASIS = '#0F1419';
export const TOMORROW_CARD_EMPHASIS_WIDTH = 1.5;
export const TODAY_DONE_SURFACE = '#F7F9F9';

export function tomorrowCardEmphasized(input: {
  now: Date;
  items: readonly { status: string; endMin?: number; endTime?: string }[];
}): boolean {
  if (input.now.getHours() >= 18) return true;
  if (input.items.length > 0 && input.items.every(item => item.status === 'completed')) return true;
  const ends = input.items
    .map(item => item.endMin)
    .filter((value): value is number => typeof value === 'number');
  if (ends.length === 0) return false;
  const lastEnd = Math.max(...ends);
  const nowMin = input.now.getHours() * 60 + input.now.getMinutes();
  return nowMin >= lastEnd;
}

export function hideNextLineForTomorrowCard(input: {
  emphasized: boolean;
  view: 'zoom' | 'overview';
  width: number;
  height: number;
}): boolean {
  return input.emphasized && input.view === 'overview';
}

export function hideOverviewStageForTomorrowCard(input: {
  emphasized: boolean;
  allDone: boolean;
  width: number;
  height: number;
}): boolean {
  if (input.allDone) return true;
  return input.emphasized && Math.max(input.width, input.height) < 700;
}

export function phoneTodayTabBarOffset(width: number, height: number): number {
  const small = Math.max(width, height) < 700;
  const bar = small ? 60 : 68;
  const safeBottom = small ? 0 : 34;
  const floor = safeBottom === 0 ? 8 : Math.max(safeBottom, 10);
  return bar + floor;
}

/** Empty zoom-arch height previously returned by layoutTodayArch for the first-screen card check. */
function emptyZoomDialHeight(width: number): number {
  const screen = Number.isFinite(width) && width > 0 ? width : 375;
  const se = screen <= 375;
  const diameter = se ? 268 : screen - 32;
  const rout = se ? 134 : diameter / 2;
  const ratio = screen >= 430 ? 66 / 199 : 64 / 180.5;
  const thickness = se ? 58 : ratio * rout;
  const rin = rout - thickness;
  const sunSize = screen >= 393 ? 30 : 26;
  const cy = 20 + rout;
  const sunTop = cy - rin + 6 + 16 + 7;
  const timeH = 16;
  const timeY = sunTop + sunSize + 6 + timeH / 2;
  const floorY = Math.max(cy, timeY + timeH / 2);
  return Math.ceil(floorY + 8);
}

export function tomorrowCardFirstScreen(input: {
  width: number;
  height: number;
  tabBarOffset: number;
  view: 'zoom' | 'overview';
  emphasized: boolean;
  hideNextLine: boolean;
  allDone?: boolean;
  archHeight?: number;
}): { cardTop: number; cardBottom: number; tabTop: number; fullyVisible: boolean } {
  const small = Math.max(input.width, input.height) < 700;
  const safeTop = small ? 20 : 59;
  const header = 78;
  const tabTop = input.height - input.tabBarOffset;
  let y = safeTop + header;
  if (input.view === 'zoom') {
    y += input.archHeight ?? emptyZoomDialHeight(input.width);
    y += 12;
    y += 148;
  } else {
    const clock = overviewClockSize('phone', input.width, input.height);
    const view = phoneClockViewSize(clock, input.width);
    y += (input.emphasized && small ? 4 : 8) + view;
    const hideStage = hideOverviewStageForTomorrowCard({
      emphasized: input.emphasized,
      allDone: Boolean(input.allDone),
      width: input.width,
      height: input.height,
    });
    if (!hideStage) {
      y += 12;
      y += input.hideNextLine ? 72 : 100;
    }
    y += hideStage ? 8 : 12;
  }
  if (input.view === 'zoom') y += 12;
  const cardTop = y;
  const cardBottom = cardTop + TOMORROW_CARD_HEIGHT;
  return {
    cardTop,
    cardBottom,
    tabTop,
    fullyVisible: cardBottom <= tabTop,
  };
}
