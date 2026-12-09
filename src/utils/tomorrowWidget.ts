/**
 * Tomorrow-prep widget snapshot and the one status line it shows.
 *
 * The widget process cannot read AsyncStorage. The app writes this JSON into
 * the iOS App Group and Android SharedPreferences, then reloads timelines.
 * Native views (widgets/tomorrow) repeat the same rules: a comma, never
 * U+00B7, and a local midnight boundary so yesterday's seal does not linger.
 */

import { PLAN_AHEAD_NOTIFY_HOUR, PLAN_AHEAD_NOTIFY_MINUTE } from './planAheadNotification';
import {
  isDateSealed,
  isLocalDateKey,
  tomorrowKeyFrom,
  type PlanSealedFile,
} from './planAhead';
import { toLocalDateString } from './dateUtils';
import { isTomorrowSheetUrl } from '../navigation/tomorrowLink';

export const TOMORROW_WIDGET_VERSION = 1;
export const TOMORROW_WIDGET_SNAPSHOT_KEY = 'tomorrowWidgetSnapshot';
/** iOS suite and the string the config plugin writes. Android uses the app's private prefs. */
export const TOMORROW_WIDGET_APP_GROUP_SUFFIX = '.widget';
export const TOMORROW_WIDGET_DEEP_LINK = 'iharu://tomorrow';

export const TOMORROW_WIDGET_COPY = {
  sealed: '내일 준비 끝 ✓',
  waiting: '아직이에요',
  empty: '내일 준비를 시작해요',
} as const;

/**
 * Home-widget surfaces. Ink on cream, and the same pair reversed in the dark.
 * Both are the brand ink / cream tokens. Contrast is checked in the unit test.
 */
export const TOMORROW_WIDGET_COLORS = {
  light: { background: '#FFF9F0', text: '#2D3436' },
  dark: { background: '#2D3436', text: '#FFF9F0' },
} as const;

export interface TomorrowWidgetSnapshot {
  version: typeof TOMORROW_WIDGET_VERSION;
  /** False until the app has written a real snapshot. The widget then stays neutral. */
  hasData: boolean;
  /** Local YYYY-MM-DD keys that are sealed right now. */
  sealedDates: string[];
  reminderEnabled: boolean;
  /** 0–23. The configured tomorrow-prep reminder hour. */
  reminderHour: number;
  /** 0–59. */
  reminderMinute: number;
  updatedAt: number;
}

export type TomorrowWidgetState = 'empty' | 'sealed' | 'reminder' | 'open';

export interface TomorrowWidgetStatus {
  state: TomorrowWidgetState;
  /** The only line the widget shows. */
  line: string;
  /** Next local midnight. A timeline entry here drops yesterday's state. */
  refreshAt: Date;
}

export type WidgetMirrorReason =
  | 'launch'
  | 'seal'
  | 'unseal'
  | 'restore'
  | 'reset'
  | 'reminder-toggle'
  | 'reminder-time';

export type DevWidgetPreview = 'sealed' | 'reminder' | 'off' | 'empty';

const CLOCK_RE = /^(\d{1,2}):(\d{2})$/;

/** `group.<bundleId>.widget`. The department head registers this entitlement. */
export function tomorrowWidgetAppGroupId(bundleId: string): string {
  const id = bundleId.trim();
  return `group.${id}.widget`;
}

/** 12-hour clock the settings row already uses: 20:30 → "8:30". No leading zero on the hour. */
export function formatPlanAheadClock(hour: number, minute: number): string | null {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')}`;
}

/** Settings subtitle. 20:30 stays "매일 저녁 8:30". A morning hour drops "저녁". */
export function planAheadSettingsSubtitle(hour: number, minute: number): string {
  const clock = formatPlanAheadClock(hour, minute);
  if (!clock) return '매일 저녁 8:30';
  return hour >= 12 ? `매일 저녁 ${clock}` : `매일 ${clock}`;
}

export function waitingLine(clock: string): string {
  return `${TOMORROW_WIDGET_COPY.waiting}, ${clock}`;
}

export function nextLocalMidnight(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
}

export function buildTomorrowWidgetSnapshot(input: {
  seals: PlanSealedFile | null;
  reminderEnabled: boolean;
  hour?: number;
  minute?: number;
  now?: Date;
}): TomorrowWidgetSnapshot {
  const hour = input.hour ?? PLAN_AHEAD_NOTIFY_HOUR;
  const minute = input.minute ?? PLAN_AHEAD_NOTIFY_MINUTE;
  const sealedDates = input.seals
    ? Object.keys(input.seals.dates).filter(date => isDateSealed(input.seals as PlanSealedFile, date)).sort()
    : [];
  return {
    version: TOMORROW_WIDGET_VERSION,
    hasData: true,
    sealedDates,
    reminderEnabled: input.reminderEnabled,
    reminderHour: hour,
    reminderMinute: minute,
    updatedAt: (input.now ?? new Date()).getTime(),
  };
}

export function serializeTomorrowWidgetSnapshot(snapshot: TomorrowWidgetSnapshot): string {
  return JSON.stringify({
    version: snapshot.version,
    hasData: snapshot.hasData,
    sealedDates: snapshot.sealedDates,
    reminderEnabled: snapshot.reminderEnabled,
    reminderHour: snapshot.reminderHour,
    reminderMinute: snapshot.reminderMinute,
    updatedAt: snapshot.updatedAt,
  });
}

export function parseTomorrowWidgetSnapshot(raw: string | null | undefined): TomorrowWidgetSnapshot | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.version !== TOMORROW_WIDGET_VERSION) return null;
  if (typeof row.hasData !== 'boolean') return null;
  if (!Array.isArray(row.sealedDates)) return null;
  const sealedDates = row.sealedDates.filter((date): date is string => (
    typeof date === 'string' && isLocalDateKey(date)
  ));
  if (typeof row.reminderEnabled !== 'boolean') return null;
  if (typeof row.reminderHour !== 'number' || typeof row.reminderMinute !== 'number') return null;
  const updatedAt = typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt) ? row.updatedAt : 0;
  return {
    version: TOMORROW_WIDGET_VERSION,
    hasData: row.hasData,
    sealedDates,
    reminderEnabled: row.reminderEnabled,
    reminderHour: row.reminderHour,
    reminderMinute: row.reminderMinute,
    updatedAt,
  };
}

/**
 * One line for `now`. A missing snapshot, a failed read, or `hasData: false`
 * is the first-run line — never a blank and never yesterday's seal.
 * After local midnight the sealed date is no longer tomorrow, so the line
 * moves on even if the app has not written again.
 */
export function tomorrowWidgetStatus(
  snapshot: TomorrowWidgetSnapshot | null | undefined,
  now: Date,
): TomorrowWidgetStatus {
  const refreshAt = nextLocalMidnight(now);
  if (!snapshot || !snapshot.hasData || snapshot.version !== TOMORROW_WIDGET_VERSION) {
    return { state: 'empty', line: TOMORROW_WIDGET_COPY.empty, refreshAt };
  }
  const tomorrow = tomorrowKeyFrom(toLocalDateString(now));
  if (tomorrow && snapshot.sealedDates.includes(tomorrow)) {
    return { state: 'sealed', line: TOMORROW_WIDGET_COPY.sealed, refreshAt };
  }
  if (snapshot.reminderEnabled) {
    const clock = formatPlanAheadClock(snapshot.reminderHour, snapshot.reminderMinute);
    if (clock) return { state: 'reminder', line: waitingLine(clock), refreshAt };
  }
  return { state: 'open', line: TOMORROW_WIDGET_COPY.waiting, refreshAt };
}

export interface WidgetMirrorInput {
  previous: Pick<TomorrowWidgetSnapshot, 'sealedDates' | 'reminderEnabled' | 'reminderHour' | 'reminderMinute'> | null;
  next: Pick<TomorrowWidgetSnapshot, 'sealedDates' | 'reminderEnabled' | 'reminderHour' | 'reminderMinute'>;
  restored?: boolean;
  reset?: boolean;
}

/**
 * When to write shared storage and reload timelines.
 * A first read writes (`launch`). Seal and unseal are date-set diffs.
 * Restore and reset always write, even when the bytes match, so a backup
 * or a wipe cannot leave the widget on the previous process's line.
 */
export function planTomorrowWidgetMirror(input: WidgetMirrorInput): {
  write: boolean;
  reasons: WidgetMirrorReason[];
} {
  const reasons: WidgetMirrorReason[] = [];
  if (input.reset) reasons.push('reset');
  if (input.restored) reasons.push('restore');
  if (!input.previous) {
    reasons.push('launch');
  } else {
    const prev = new Set(input.previous.sealedDates);
    const next = new Set(input.next.sealedDates);
    if ([...next].some(date => !prev.has(date))) reasons.push('seal');
    if ([...prev].some(date => !next.has(date))) reasons.push('unseal');
    if (input.previous.reminderEnabled !== input.next.reminderEnabled) reasons.push('reminder-toggle');
    if (
      input.previous.reminderHour !== input.next.reminderHour
      || input.previous.reminderMinute !== input.next.reminderMinute
    ) {
      reasons.push('reminder-time');
    }
  }
  return { write: reasons.length > 0, reasons };
}

const PREVIEW_KINDS: Record<string, DevWidgetPreview> = {
  sealed: 'sealed',
  reminder: 'reminder',
  on: 'reminder',
  unsealed: 'reminder',
  off: 'off',
  empty: 'empty',
  first: 'empty',
  start: 'empty',
};

/** Dev-only `-widgetPreview sealed|reminder|off|empty`. Unknown values do nothing. */
export function devWidgetPreviewFromLaunch(value: unknown): DevWidgetPreview | null {
  if (typeof value !== 'string') return null;
  const token = value.trim().toLowerCase();
  return PREVIEW_KINDS[token] ?? null;
}

/** Dev-only `-widgetTime 20:30` (24-hour). The widget then shows "8:30". */
export function devWidgetClockFromLaunch(value: unknown): { hour: number; minute: number } | null {
  if (typeof value !== 'string') return null;
  const match = CLOCK_RE.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!formatPlanAheadClock(hour, minute)) return null;
  return { hour, minute };
}

export function devPreviewFromUrl(url: string | null | undefined): {
  kind: DevWidgetPreview;
  clock: { hour: number; minute: number } | null;
} | null {
  if (!url || !isTomorrowSheetUrl(url)) return null;
  const query = url.split('?')[1]?.split('#')[0];
  if (!query) return null;
  const params = new URLSearchParams(query);
  const kind = devWidgetPreviewFromLaunch(params.get('preview'));
  if (!kind) return null;
  return { kind, clock: devWidgetClockFromLaunch(params.get('time')) };
}

/** Snapshot a dev launch writes instead of the stored seals. `empty` is the neutral line. */
export function previewTomorrowWidgetSnapshot(
  kind: DevWidgetPreview,
  now: Date,
  clock?: { hour: number; minute: number } | null,
): TomorrowWidgetSnapshot {
  const hour = clock?.hour ?? PLAN_AHEAD_NOTIFY_HOUR;
  const minute = clock?.minute ?? PLAN_AHEAD_NOTIFY_MINUTE;
  const tomorrow = tomorrowKeyFrom(toLocalDateString(now));
  const base = {
    version: 1 as const,
    reminderHour: hour,
    reminderMinute: minute,
    updatedAt: now.getTime(),
  };
  if (kind === 'empty') {
    return { ...base, hasData: false, sealedDates: [], reminderEnabled: false };
  }
  if (kind === 'sealed') {
    return {
      ...base,
      hasData: true,
      sealedDates: tomorrow ? [tomorrow] : [],
      reminderEnabled: true,
    };
  }
  if (kind === 'off') {
    return { ...base, hasData: true, sealedDates: [], reminderEnabled: false };
  }
  return { ...base, hasData: true, sealedDates: [], reminderEnabled: true };
}
