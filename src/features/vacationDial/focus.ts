/**
 * Live focus copy for the dial detail card.
 * Times stay tabular and never show raw undefined values.
 */

import { formatRange, fromMinutes } from '../../utils/planList';
import { DAY_MINUTES, wrapMinute, type DialSlice } from './geometry';

export type FocusLiveState = {
  isNow: boolean;
  remainingMin: number | null;
  elapsedMin: number | null;
  progress: number | null;
};

export function liveStateForSlice(
  slice: DialSlice,
  nowMin: number | null,
): FocusLiveState {
  if (nowMin == null) {
    return { isNow: false, remainingMin: null, elapsedMin: null, progress: null };
  }
  const now = wrapMinute(nowMin);
  const start = wrapMinute(slice.startMin);
  const duration = slice.durationMin;
  if (duration <= 0) {
    return { isNow: false, remainingMin: null, elapsedMin: null, progress: null };
  }
  let elapsed: number;
  if (slice.endMin > DAY_MINUTES) {
    elapsed = now >= start ? now - start : now + DAY_MINUTES - start;
  } else {
    elapsed = now - slice.startMin;
  }
  const isNow = elapsed >= 0 && elapsed < duration;
  if (!isNow) {
    return { isNow: false, remainingMin: null, elapsedMin: null, progress: null };
  }
  const remainingMin = Math.max(0, duration - elapsed);
  return {
    isNow: true,
    remainingMin,
    elapsedMin: elapsed,
    progress: Math.min(1, Math.max(0, elapsed / duration)),
  };
}

export function sliceTimeLabel(slice: DialSlice): string {
  const start = fromMinutes(wrapMinute(slice.startMin));
  const endMin = slice.endMin >= DAY_MINUTES && slice.endMin % DAY_MINUTES === 0
    ? DAY_MINUTES
    : wrapMinute(slice.endMin);
  const end = endMin === DAY_MINUTES ? '24:00' : fromMinutes(endMin);
  return formatRange(start, end);
}

export function remainingLabel(remainingMin: number | null): string | null {
  if (remainingMin == null) return null;
  if (remainingMin <= 0) return '곧 끝나요';
  if (remainingMin < 60) return `${remainingMin}분 남음`;
  const hours = Math.floor(remainingMin / 60);
  const minutes = remainingMin % 60;
  if (minutes === 0) return `${hours}시간 남음`;
  return `${hours}시간 ${minutes}분 남음`;
}

export function minutesUntilNext(nowMin: number, nextStartMin: number): number {
  const delta = wrapMinute(nextStartMin) - wrapMinute(nowMin);
  return delta >= 0 ? delta : delta + DAY_MINUTES;
}

export function untilNextLabel(minutes: number | null): string | null {
  if (minutes == null) return null;
  if (minutes <= 0) return '다음 일정 시작';
  if (minutes < 60) return `다음 일정까지 ${minutes}분`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `다음 일정까지 ${hours}시간`;
  return `다음 일정까지 ${hours}시간 ${rest}분`;
}

export function nextSummaryLine(name: string, startTime: string): string {
  return `다음  ${name}  ${startTime}`;
}

export function focusTitle(slice: DialSlice): string {
  if (slice.kind === 'gap') return '자유 시간';
  return slice.name && slice.name.trim() ? slice.name : '활동';
}

export const NOW_DOING_LABEL = '지금 하는 중';
export const GAP_PROMPT = '자유 시간';
export const GAP_ACTION = '+ 이 시간에 추가';
export const EDIT_ACTION = '수정';
export const OVERVIEW_LABEL = '전체 보기';
export const NOW_VIEW_LABEL = '지금 보기';
export const ZOOM_LABEL = '확대';
export const LIST_LABEL = '목록';
export const CLOCK_LABEL = '시계';
export const EMPTY_CLOCK_TITLE = '아직 일정이 없어요';
export const EMPTY_PRESET_CTA = '방학 하루 넣기';
export const CLOCK_TOGGLE_TO_CLOCK = '시계로 보기';
export const CLOCK_TOGGLE_TO_LIST = '목록으로 보기';
export const PRESET_MENU_LABEL = '방학 프리셋 적용';
export const CLOCK_TOGGLE_LIST_ICON = 'ih-document';
export const CLOCK_TOGGLE_CLOCK_ICON = 'ih-today';
