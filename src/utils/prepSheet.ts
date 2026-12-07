/**
 * Tomorrow-prep sheet session.
 *
 * One host Modal shows either the prep sheet or the long-press time sheet.
 * Swapping two Modal elements drops the first tap after Android BACK, because
 * each Modal is its own dialog window. Transitions stay in this reducer so
 * BACK from the time sheet returns to the prep sheet without closing the host.
 *
 * The screen's `todayKey` lags the real clock by about a second after midnight.
 * place() and seal() re-read the clock here first. A rolled day aborts, closes
 * the sheet, and returns the toast the screen already knows how to show.
 */
import { toLocalDateString } from './dateUtils';
import { isLocalDateKey, isPlanTargetStale } from './planAhead';

export const DATE_ROLLED_TOAST = '날짜가 바뀌었어요. 고른 건 오늘 일정에 있어요';

export type PlanClockGuard =
  | { ok: true; todayKey: string }
  | { ok: false; reason: 'date-rolled'; toast: typeof DATE_ROLLED_TOAST; todayKey: string };

/**
 * Live calendar day versus the sheet target.
 * Abort when the target is no longer strictly in the future, or when the
 * screen's today is no longer the clock's today. `now` is for tests.
 */
export function guardPlanClock(input: {
  targetKey: string;
  screenTodayKey: string;
  now?: Date;
}): PlanClockGuard {
  const now = input.now ?? new Date();
  const todayKey = toLocalDateString(now);
  const rolled = input.screenTodayKey !== todayKey;
  const notFuture = !isLocalDateKey(input.targetKey) || input.targetKey <= todayKey;
  if (rolled || notFuture) {
    return { ok: false, reason: 'date-rolled', toast: DATE_ROLLED_TOAST, todayKey };
  }
  return { ok: true, todayKey };
}

export type PrepSheetState =
  | null
  | { kind: 'tomorrow' }
  | { kind: 'time'; itemId: string };

export type PrepSheetEvent =
  | { type: 'open-tomorrow' }
  | { type: 'open-time'; itemId: string }
  | { type: 'back' }
  | { type: 'dismiss' }
  | { type: 'close-time' }
  | { type: 'close-all' }
  | { type: 'rollover' };

/**
 * Tomorrow BACK closes the host. Time-sheet BACK (and its close button)
 * returns to the prep sheet, so the host Modal stays open.
 * List-mode BACK is handled inside TomorrowSheet and does not reach here.
 */
export function prepSheetReducer(state: PrepSheetState, event: PrepSheetEvent): PrepSheetState {
  switch (event.type) {
    case 'open-tomorrow':
      return { kind: 'tomorrow' };
    case 'open-time':
      return { kind: 'time', itemId: event.itemId };
    case 'close-time':
      return state?.kind === 'time' ? { kind: 'tomorrow' } : state;
    case 'back':
    case 'dismiss':
      if (state?.kind === 'time') return { kind: 'tomorrow' };
      return null;
    case 'close-all':
    case 'rollover':
      return null;
    default:
      return state;
  }
}

/** The single host. Tomorrow ↔ time keeps `visible` true. */
export function prepSheetHost(state: PrepSheetState): {
  visible: boolean;
  view: 'tomorrow' | 'time' | null;
} {
  if (!state) return { visible: false, view: null };
  return { visible: true, view: state.kind };
}

export interface PrepSession {
  sheet: PrepSheetState;
  targetKey: string | null;
  todayKey: string;
}

/**
 * Body of the Today screen effect. When the sheet's target is no longer
 * tomorrow, close it. Returns whether this call closed the sheet.
 */
export function runPrepRolloverEffect(
  session: PrepSession,
  closeSheet: () => void,
  clearTarget: () => void,
): { closed: boolean; sheet: PrepSheetState; targetKey: string | null } {
  if (!session.sheet || !session.targetKey || !isPlanTargetStale(session.targetKey, session.todayKey)) {
    return { closed: false, sheet: session.sheet, targetKey: session.targetKey };
  }
  closeSheet();
  clearTarget();
  return { closed: true, sheet: null, targetKey: null };
}
