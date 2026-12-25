/**
 * Phone Today clock side. Default is the right-handed dial.
 * Stored locally; not part of backup.
 */

export type ClockSide = 'right' | 'left';

export const CLOCK_POSITION_KEY = '@iharu.clockPosition';

export const CLOCK_SIDE_DEFAULT: ClockSide = 'right';

export const CLOCK_POSITION_OPTIONS: readonly { id: ClockSide; label: string }[] = [
  { id: 'right', label: '오른쪽 (기본)' },
  { id: 'left', label: '왼쪽' },
];

export interface ClockPositionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function isClockSide(value: string | null | undefined): value is ClockSide {
  return value === 'right' || value === 'left';
}

export async function readClockPosition(storage: ClockPositionStorage): Promise<ClockSide> {
  try {
    const raw = await storage.getItem(CLOCK_POSITION_KEY);
    return isClockSide(raw) ? raw : CLOCK_SIDE_DEFAULT;
  } catch {
    return CLOCK_SIDE_DEFAULT;
  }
}

export async function writeClockPosition(storage: ClockPositionStorage, side: ClockSide): Promise<void> {
  await storage.setItem(CLOCK_POSITION_KEY, side);
}
