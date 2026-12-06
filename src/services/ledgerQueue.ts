/**
 * In-process queue for allowance-ledger writes. One promise chain, no library.
 * Read-modify-write of the ledger runs here so two saves cannot drop a line.
 * Listeners run after the write and after the queue has moved on, so a
 * listener that starts another ledger write cannot deadlock on this chain.
 */

let tail: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

export function withLedgerLock<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.then(() => undefined, () => undefined);
  return run;
}

/** Fires after a ledger write has been stored. Same shape as subscribePlanSeals. */
export function subscribeLedger(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyLedger(): void {
  for (const listener of listeners) listener();
}

/** Run `task` alone. When it reports `wrote`, notify subscribers once. */
export async function withLedgerCommit<T>(
  task: () => Promise<{ result: T; wrote: boolean }>,
): Promise<T> {
  const { result, wrote } = await withLedgerLock(task);
  if (wrote) notifyLedger();
  return result;
}
