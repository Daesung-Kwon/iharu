/**
 * Desk-focus clock hides the docked tab bar. The navigator subscribes;
 * Today writes while Option B is open.
 */

let hideTabBar = false;
const listeners = new Set<() => void>();

export function setTodayDeskFocusActive(active: boolean): void {
  if (hideTabBar === active) return;
  hideTabBar = active;
  listeners.forEach(listener => listener());
}

export function todayHidesTabBar(): boolean {
  return hideTabBar;
}

export function subscribeTodayChrome(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
