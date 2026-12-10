/**
 * Dev-only preview of 1.2.1 UI states. Does not move the device clock.
 * Production reads stay on `live`. Bind launch args from src/dev/bindUiPreview.
 */

import type { Activity } from '../types';

export type UiSurfacePreview = 'live' | 'link' | 'card' | 'line';
export type UiLedgerPreview = 'live' | 'empty' | 'zero';
export type UiSheetPreview = 'live' | 'empty' | 'over-cap' | 'sealed-read';

export interface UiPreviewState {
  surface: UiSurfacePreview;
  ledger: UiLedgerPreview;
  sheet: UiSheetPreview;
}

export interface UiPreviewPatch {
  surface?: UiSurfacePreview;
  ledger?: UiLedgerPreview;
  sheet?: UiSheetPreview;
  /** Open the tomorrow sheet on the focused screen. */
  open?: boolean;
  /** Enter time mode inside the open sheet. */
  time?: boolean;
  /** Fire the date-change toast. */
  toast?: boolean;
}

const SURFACES = new Set<UiSurfacePreview>(['live', 'link', 'card', 'line']);
const LEDGERS = new Set<UiLedgerPreview>(['live', 'empty', 'zero']);
const SHEETS = new Set<UiSheetPreview>(['live', 'empty', 'over-cap', 'sealed-read']);

const liveState = (): UiPreviewState => ({ surface: 'live', ledger: 'live', sheet: 'live' });

let state: UiPreviewState = liveState();
const listeners = new Set<() => void>();
const events = new Set<(name: 'open-tomorrow' | 'open-time') => void>();
let pendingTime = false;
let pendingOpen = false;

export function getUiPreview(): UiPreviewState {
  return state;
}

export function subscribeUiPreview(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setUiPreview(patch: Partial<UiPreviewState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeUiEvent(listener: (name: 'open-tomorrow' | 'open-time') => void): () => void {
  events.add(listener);
  return () => { events.delete(listener); };
}

export function emitUiEvent(name: 'open-tomorrow' | 'open-time'): void {
  if (name === 'open-time') pendingTime = true;
  if (name === 'open-tomorrow') pendingOpen = true;
  for (const listener of events) listener(name);
}

/** True once, when a preview asked to open the sheet before a screen was listening. */
export function consumePreviewOpen(): boolean {
  const pending = pendingOpen;
  pendingOpen = false;
  return pending;
}

export function consumePreviewTimeMode(): boolean {
  const pending = pendingTime;
  pendingTime = false;
  return pending;
}

export function clearPreviewTimeMode(): void {
  pendingTime = false;
}

export function requestPreviewTimeMode(): void {
  pendingTime = true;
  emitUiEvent('open-time');
}

function oneOf<T extends string>(value: string | undefined, allowed: Set<T>): T | undefined {
  if (!value) return undefined;
  return allowed.has(value as T) ? value as T : undefined;
}

/** Query or launch-arg bag. Unknown values are ignored. `sheet=time` opens time mode. */
export function parseUiPreviewParams(input: Record<string, string | undefined>): UiPreviewPatch {
  const sheetRaw = input.sheet;
  const time = input.time === '1' || sheetRaw === 'time';
  const sheet = oneOf(sheetRaw === 'time' ? undefined : sheetRaw, SHEETS);
  const toast = input.toast === '1';
  const open = input.open === '1' || time || (sheet != null && sheet !== 'live');
  return {
    surface: oneOf(input.surface, SURFACES),
    ledger: oneOf(input.ledger, LEDGERS),
    sheet,
    open,
    time,
    toast,
  };
}

export function applyUiPreviewPatch(patch: UiPreviewPatch): void {
  const next: Partial<UiPreviewState> = {};
  if (patch.surface) next.surface = patch.surface;
  if (patch.ledger) next.ledger = patch.ledger;
  if (patch.sheet) next.sheet = patch.sheet;
  if (Object.keys(next).length > 0) setUiPreview(next);
  if (patch.open) emitUiEvent('open-tomorrow');
  if (patch.time) requestPreviewTimeMode();
}

/** Five distinct activities so the >3 helper and the read summary can be reached. */
export function previewCapActivities(): Activity[] {
  return [1, 2, 3, 4, 5].map(n => ({
    id: `preview-cap-${n}`,
    name: `활동 ${n}`,
    emojiKey: 'pin',
    colorKey: 'yellow' as const,
    durationMinutes: 30,
    category: 'play' as const,
    isDefault: false,
    createdAt: '',
    updatedAt: '',
  }));
}

export function resetUiPreviewForTests(): void {
  state = liveState();
  listeners.clear();
  events.clear();
  pendingTime = false;
  pendingOpen = false;
}
