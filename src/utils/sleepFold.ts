/**
 * Phone sleep-fold mapping (option 3). Pure geometry, no React Native imports.
 * 12:00 stays at 0 degrees. Folded sleep occupies 45 degrees.
 */

export const SLEEP_FOLD_DEG = 45;
export const SLEEP_FOLD_MIN_MINUTES = 180;
export const DAY_MINUTES = 1440;

export type SleepBlock = {
  id: string;
  startMin: number;
  endMin: number;
  kind?: string;
};

export type SleepFoldMapping = {
  folded: boolean;
  startMin: number | null;
  endMin: number | null;
  sleepMinutes: number;
  awakeMinutes: number;
  angle: (minute: number) => number;
  inverse: (theta: number) => number;
  span: (startMin: number, endMin: number) => { start: number; end: number; width: number };
  tap: (theta: number) =>
    | { type: 'sleep'; startMin: number; endMin: number; minutes: number }
    | { type: 'time'; minute: number };
  inSleep: (minute: number) => boolean;
  sleepLabel: () => string | null;
};

export function sleepFoldAngleDelta(actual: number, expected: number): number {
  const delta = Math.abs((((actual - expected) % 360) + 360) % 360);
  return Math.min(delta, 360 - delta);
}

function mod(value: number, span: number): number {
  return ((value % span) + span) % span;
}

function validSleep(startMin: number, endMin: number): boolean {
  return Number.isFinite(startMin)
    && Number.isFinite(endMin)
    && startMin >= 0
    && startMin < DAY_MINUTES
    && endMin >= 0
    && endMin < DAY_MINUTES
    && startMin !== endMin;
}

export function phoneFormFactor(input: {
  platform: string;
  isPad: boolean;
  screenWidth: number;
  screenHeight: number;
  windowWidth: number;
  windowHeight: number;
}): 'phone' | 'tablet' {
  if (input.platform === 'ios' && input.isPad) return 'tablet';
  const screenShort = Math.min(input.screenWidth, input.screenHeight);
  const short = screenShort > 0 ? screenShort : Math.min(input.windowWidth, input.windowHeight);
  return short < 600 ? 'phone' : 'tablet';
}

function crossesMidnight(startMin: number, endMin: number): boolean {
  return startMin > endMin && endMin > 0;
}

export function selectFoldSleep(
  defaultSleep: SleepBlock | null,
  blocks: readonly SleepBlock[],
): SleepBlock | null {
  if (defaultSleep) {
    if (defaultSleep.kind && defaultSleep.kind !== 'sleep') return null;
    if (!validSleep(defaultSleep.startMin, defaultSleep.endMin)) return null;
    return defaultSleep;
  }
  const candidates = blocks.filter(block => (
    (!block.kind || block.kind === 'sleep')
    && validSleep(block.startMin, block.endMin)
    && crossesMidnight(block.startMin, block.endMin)
  ));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const dur = mod(b.endMin - b.startMin, DAY_MINUTES) - mod(a.endMin - a.startMin, DAY_MINUTES);
    if (dur !== 0) return dur;
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return candidates[0];
}

export function createSleepFoldMapping(input: {
  device: 'phone' | 'tablet';
  sleep: { startMin: number; endMin: number } | null;
}): SleepFoldMapping {
  const sleep = input.sleep;
  const valid = Boolean(sleep && validSleep(sleep.startMin, sleep.endMin));
  const startMin = valid && sleep ? mod(sleep.startMin, DAY_MINUTES) : null;
  const endMin = valid && sleep ? mod(sleep.endMin, DAY_MINUTES) : null;
  const sleepMinutes = startMin != null && endMin != null ? mod(endMin - startMin, DAY_MINUTES) : 0;
  const awakeMinutes = DAY_MINUTES - sleepMinutes;
  const folded = input.device === 'phone' && valid && sleepMinutes > SLEEP_FOLD_MIN_MINUTES;

  const inSleep = (minute: number) => {
    if (startMin == null || sleepMinutes <= 0) return false;
    return mod(minute - startMin, DAY_MINUTES) < sleepMinutes;
  };

  const raw = (minute: number) => {
    const t = mod(minute, DAY_MINUTES);
    if (!folded || endMin == null) return t * 0.25;
    const u = mod(t - endMin, DAY_MINUTES);
    if (u < awakeMinutes) return (u * (360 - SLEEP_FOLD_DEG)) / awakeMinutes;
    return (360 - SLEEP_FOLD_DEG) + ((u - awakeMinutes) * SLEEP_FOLD_DEG) / sleepMinutes;
  };

  const angle = (minute: number) => mod(raw(minute) - raw(12 * 60), 360);

  const inverse = (theta: number) => {
    const a = mod(theta, 360);
    if (!folded || endMin == null) return mod(12 * 60 + a * 4, DAY_MINUTES);
    const fromWake = mod(a - angle(endMin), 360);
    if (fromWake < 360 - SLEEP_FOLD_DEG) {
      return mod(endMin + (fromWake * awakeMinutes) / (360 - SLEEP_FOLD_DEG), DAY_MINUTES);
    }
    return mod(endMin + awakeMinutes + ((fromWake - (360 - SLEEP_FOLD_DEG)) * sleepMinutes) / SLEEP_FOLD_DEG, DAY_MINUTES);
  };

  const span = (start: number, end: number) => {
    const duration = mod(end - start, DAY_MINUTES);
    let width = 0;
    if (!folded) {
      width = duration * 0.25;
    } else {
      let cur = mod(start, DAY_MINUTES);
      let remaining = duration;
      while (remaining > 0) {
        const asleep = inSleep(cur);
        const boundary = asleep ? endMin! : startMin!;
        let step = mod(boundary - cur, DAY_MINUTES);
        if (step === 0) step = DAY_MINUTES;
        step = Math.min(step, remaining);
        width += step * (asleep ? SLEEP_FOLD_DEG / sleepMinutes : (360 - SLEEP_FOLD_DEG) / awakeMinutes);
        cur = mod(cur + step, DAY_MINUTES);
        remaining -= step;
      }
    }
    return { start: angle(start), end: angle(end), width };
  };

  const tap = (theta: number) => {
    const a = mod(theta, 360);
    if (folded && startMin != null && endMin != null && mod(a - angle(startMin), 360) < SLEEP_FOLD_DEG) {
      return { type: 'sleep' as const, startMin, endMin, minutes: sleepMinutes };
    }
    return { type: 'time' as const, minute: inverse(a) };
  };

  const sleepLabel = () => {
    if (!valid || sleepMinutes <= 0) return null;
    const hours = Math.floor(sleepMinutes / 60);
    const mins = sleepMinutes % 60;
    if (hours > 0 && mins > 0) return `잠 ${hours}시간 ${mins}분`;
    if (hours > 0) return `잠 ${hours}시간`;
    return `잠 ${mins}분`;
  };

  return {
    folded,
    startMin,
    endMin,
    sleepMinutes,
    awakeMinutes,
    angle,
    inverse,
    span,
    tap,
    inSleep,
    sleepLabel,
  };
}
