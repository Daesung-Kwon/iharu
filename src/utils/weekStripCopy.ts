/**
 * Week-strip kept-day line.
 * Zero kept shows nothing; the dots carry the week. A kept day stays a compliment.
 */
export function weekKeptSummary(kept: number): string {
  return kept > 0 ? `${kept}일 지켰어요` : '';
}

/** Phone strip prefixes the week that contains today. Empty when nothing is kept. */
export function weekKeptLine(kept: number, containsToday: boolean): string {
  const summary = weekKeptSummary(kept);
  if (!summary) return '';
  return containsToday ? `이번 주 ${summary}` : summary;
}
