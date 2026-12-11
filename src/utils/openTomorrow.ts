/**
 * One opener for the tomorrow-prep sheet.
 * TodayScreen registers the implementation (the only seal() path).
 * The plan tab calls openTomorrow() and must not seal or move the selected date.
 */
type OpenTomorrow = () => void;

let current: OpenTomorrow | null = null;
let pending = false;
/** Tab to go back to when the sheet closes (the sheet lives on Today). */
export type TomorrowReturn = 'PlanSchedule';
let returnTo: TomorrowReturn | null = null;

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
export function openTomorrow(opts?: { returnTo?: TomorrowReturn }): boolean {
  returnTo = opts?.returnTo ?? null;
  if (current) {
    current();
    return true;
  }
  pending = true;
  return false;
}

/** Read once when the sheet closes: where the user came from, or null to stay on Today. */
export function takeTomorrowReturn(): TomorrowReturn | null {
  const back = returnTo;
  returnTo = null;
  return back;
}

/** Test hook. Drops a registered opener and any tap that arrived first. */
export function resetOpenTomorrowForTests(): void {
  current = null;
  pending = false;
  returnTo = null;
}
