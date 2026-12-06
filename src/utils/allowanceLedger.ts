/**
 * 용돈 장부. Pure parse, balance, and restore choice.
 * Restore does not merge lines: the longer list wins, and a tie keeps the
 * device copy. Merging would pay the same payout twice.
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
    if (!isAllowanceEntry(row) || seen.has(row.id)) continue;
    seen.add(row.id);
    entries.push({
      id: row.id,
      at: row.at,
      kind: row.kind,
      date: row.date,
      amount: row.amount,
      ...(row.itemId ? { itemId: row.itemId } : {}),
      ...(row.activityId ? { activityId: row.activityId } : {}),
      ...(row.note ? { note: row.note } : {}),
      rateSnapshot: row.rateSnapshot,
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
 * Longer list wins. Equal length keeps the device copy (no confirm UI in
 * this slice, and merging would duplicate a payout).
 */
export function chooseLedger(local: readonly AllowanceEntry[], incoming: readonly AllowanceEntry[]): AllowanceEntry[] {
  const pick = incoming.length > local.length ? incoming : local;
  return pick.map(entry => ({ ...entry }));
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
