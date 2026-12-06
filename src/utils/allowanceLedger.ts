/**
 * 용돈 장부. Pure parse, balance, and restore merge.
 * Restore unions lines by id. A payout on only one side is kept.
 * The same id on both sides keeps the device line, so a line is not paid twice.
 */
import { DEFAULT_ALLOWANCE_RATE, isAllowanceRate, PAYOUT_STEP, ALLOWANCE_NOTE_MAX, AllowanceRate } from './allowancePoints';

export type AllowanceKind = 'plan_card' | 'achieve_item' | 'day_bonus' | 'payout' | 'adjust';

export interface AllowanceEntry {
  id: string;
  /** ISO timestamp when the line was written. */
  at: string;
  kind: AllowanceKind;
  /** Plan date, or the day a payout/adjust was recorded. Local YYYY-MM-DD. */
  date: string;
  /** Won. Accrual is positive. Payout is negative. Adjust is signed. */
  amount: number;
  itemId?: string;
  activityId?: string;
  note?: string;
  /** R at the time the line was written. */
  rateSnapshot: number;
}

export interface AllowanceConfig {
  rate: AllowanceRate;
  updatedAt: string;
}

const KINDS: ReadonlySet<string> = new Set(['plan_card', 'achieve_item', 'day_bonus', 'payout', 'adjust']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function defaultAllowanceConfig(): AllowanceConfig {
  return { rate: DEFAULT_ALLOWANCE_RATE, updatedAt: '' };
}

export function balanceOf(entries: readonly AllowanceEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

function isIso(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));
}

function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

export function isAllowanceEntry(value: unknown): value is AllowanceEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || row.id.length === 0) return false;
  if (!isIso(row.at)) return false;
  if (typeof row.kind !== 'string' || !KINDS.has(row.kind)) return false;
  if (!isDateKey(row.date)) return false;
  if (typeof row.amount !== 'number' || !Number.isInteger(row.amount) || row.amount === 0) return false;
  if (typeof row.rateSnapshot !== 'number' || !Number.isInteger(row.rateSnapshot) || row.rateSnapshot <= 0) return false;
  if (row.itemId !== undefined && typeof row.itemId !== 'string') return false;
  if (row.activityId !== undefined && typeof row.activityId !== 'string') return false;
  if (row.note !== undefined && typeof row.note !== 'string') return false;
  return true;
}

/**
 * Id for a line written before ledger ids existed.
 * Stable for the same type, date, amount, createdAt (`at`), item, activity,
 * note, and rate. Two copies of that line collapse; a line that exists on
 * only one side is kept. A line that already has an id does not use this.
 * Shape: `legacy:` + JSON [kind, date, amount, at, itemId, activityId, note, rateSnapshot].
 */
export function legacyLedgerId(row: {
  kind: string;
  date: string;
  amount: number;
  at: string;
  itemId?: string;
  activityId?: string;
  note?: string;
  rateSnapshot: number;
}): string {
  return `legacy:${JSON.stringify([
    row.kind,
    row.date,
    row.amount,
    row.at,
    row.itemId ?? '',
    row.activityId ?? '',
    row.note ?? '',
    row.rateSnapshot,
  ])}`;
}

function withLedgerId(row: unknown): unknown {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return row;
  const rec = row as Record<string, unknown>;
  if (typeof rec.id === 'string' && rec.id.length > 0) return row;
  if (typeof rec.kind !== 'string' || typeof rec.date !== 'string' || typeof rec.at !== 'string') return row;
  if (typeof rec.amount !== 'number' || typeof rec.rateSnapshot !== 'number') return row;
  const itemId = typeof rec.itemId === 'string' ? rec.itemId : undefined;
  const activityId = typeof rec.activityId === 'string' ? rec.activityId : undefined;
  const note = typeof rec.note === 'string' ? rec.note : undefined;
  return {
    ...rec,
    id: legacyLedgerId({
      kind: rec.kind,
      date: rec.date,
      amount: rec.amount,
      at: rec.at,
      rateSnapshot: rec.rateSnapshot,
      ...(itemId ? { itemId } : {}),
      ...(activityId ? { activityId } : {}),
      ...(note ? { note } : {}),
    }),
  };
}

export function parseAllowanceLedger(raw: unknown): AllowanceEntry[] {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw) return [];
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const entries: AllowanceEntry[] = [];
  for (const row of value) {
    const keyed = withLedgerId(row);
    if (!isAllowanceEntry(keyed) || seen.has(keyed.id)) continue;
    seen.add(keyed.id);
    entries.push({
      id: keyed.id,
      at: keyed.at,
      kind: keyed.kind,
      date: keyed.date,
      amount: keyed.amount,
      ...(keyed.itemId ? { itemId: keyed.itemId } : {}),
      ...(keyed.activityId ? { activityId: keyed.activityId } : {}),
      ...(keyed.note ? { note: keyed.note } : {}),
      rateSnapshot: keyed.rateSnapshot,
    });
  }
  return entries;
}

export function parseAllowanceConfig(raw: unknown): AllowanceConfig {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw) return defaultAllowanceConfig();
    try {
      value = JSON.parse(raw);
    } catch {
      return defaultAllowanceConfig();
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return defaultAllowanceConfig();
  const row = value as Record<string, unknown>;
  const rate = isAllowanceRate(row.rate) ? row.rate : DEFAULT_ALLOWANCE_RATE;
  const updatedAt = typeof row.updatedAt === 'string' ? row.updatedAt : '';
  return { rate, updatedAt };
}

export function isAllowanceConfig(value: unknown): value is AllowanceConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return isAllowanceRate(row.rate) && typeof row.updatedAt === 'string' && Object.keys(row).every(key => key === 'rate' || key === 'updatedAt');
}

/**
 * Union by id. Device lines stay in their order; incoming lines whose id is
 * new are appended. The same id keeps the device copy (first argument), so a
 * payout is never dropped and is never written twice. Ids missing on old
 * lines are assigned by `legacyLedgerId` in `parseAllowanceLedger` before this
 * runs.
 */
export function mergeLedger(local: readonly AllowanceEntry[], incoming: readonly AllowanceEntry[]): AllowanceEntry[] {
  const seen = new Set<string>();
  const merged: AllowanceEntry[] = [];
  for (const entry of [...local, ...incoming]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push({ ...entry });
  }
  return merged;
}

/** @deprecated Use mergeLedger. Kept so older call sites keep the union. */
export function chooseLedger(local: readonly AllowanceEntry[], incoming: readonly AllowanceEntry[]): AllowanceEntry[] {
  return mergeLedger(local, incoming);
}

/** A missing or older config loses to the one with the later updatedAt. */
export function chooseConfig(local: AllowanceConfig, incoming: AllowanceConfig): AllowanceConfig {
  if (!local.updatedAt) return incoming.updatedAt ? incoming : local;
  if (!incoming.updatedAt) return local;
  return incoming.updatedAt > local.updatedAt ? incoming : local;
}

export function normalizeNote(note: string): string {
  return note.replace(/\s+/g, ' ').trim().slice(0, ALLOWANCE_NOTE_MAX);
}

export type LedgerWrite =
  | { ok: true; entry: AllowanceEntry }
  | { ok: false; reason: 'amount' | 'memo' | 'balance' };

/** Positive won to subtract, multiple of PAYOUT_STEP, not above the balance. Memo required. */
export function planPayout(
  entries: readonly AllowanceEntry[],
  amount: number,
  memo: string,
  opts: { today: string; nowIso: string; id: string; rate: AllowanceRate },
): LedgerWrite {
  const note = normalizeNote(memo);
  if (!note) return { ok: false, reason: 'memo' };
  if (!Number.isInteger(amount) || amount <= 0 || amount % PAYOUT_STEP !== 0) return { ok: false, reason: 'amount' };
  if (amount > balanceOf(entries)) return { ok: false, reason: 'balance' };
  return {
    ok: true,
    entry: {
      id: opts.id,
      at: opts.nowIso,
      kind: 'payout',
      date: opts.today,
      amount: -amount,
      note,
      rateSnapshot: opts.rate,
    },
  };
}

/** Signed correction. Reason required. The balance cannot go below zero. */
export function planAdjust(
  entries: readonly AllowanceEntry[],
  amount: number,
  reason: string,
  opts: { today: string; nowIso: string; id: string; rate: AllowanceRate },
): LedgerWrite {
  const note = normalizeNote(reason);
  if (!note) return { ok: false, reason: 'memo' };
  if (!Number.isInteger(amount) || amount === 0) return { ok: false, reason: 'amount' };
  if (balanceOf(entries) + amount < 0) return { ok: false, reason: 'balance' };
  return {
    ok: true,
    entry: {
      id: opts.id,
      at: opts.nowIso,
      kind: 'adjust',
      date: opts.today,
      amount,
      note,
      rateSnapshot: opts.rate,
    },
  };
}
