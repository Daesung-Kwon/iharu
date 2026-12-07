/**
 * One opener for the tomorrow-prep sheet.
 * TodayScreen registers the implementation (the only seal() path).
 * The plan tab calls openTomorrow() and must not seal or move the selected date.
 */
type OpenTomorrow = () => void;

let current: OpenTomorrow | null = null;
let pending = false;

export function registerOpenTomorrow(opener: OpenTomorrow): () => void {
  current = opener;
  if (pending) {
    pending = false;
    opener();
  }
  return () => {
    if (current === opener) current = null;
  };
}

/** Returns true when the sheet opened now. False queues it for the next register. */
export function openTomorrow(): boolean {
  if (current) {
    current();
    return true;
  }
  pending = true;
  return false;
}

/** Test hook. Drops a registered opener and any tap that arrived first. */
export function resetOpenTomorrowForTests(): void {
  current = null;
  pending = false;
}
