import { useEffect, useState } from 'react';
import { bindMinuteClock } from '../utils/remainingRing';

/**
 * Local clock for the current-activity ring.
 * While `active` is false no timer runs. Turning it off, or unmounting,
 * clears the boundary timeout and the 60s interval.
 */
export function useMinuteClock(active: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    return bindMinuteClock(setNow);
  }, [active]);
  return now;
}
