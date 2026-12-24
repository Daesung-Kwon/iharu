/**
 * Pure schedule item updates (ScheduleContext uses these; tests cover them).
 */
import type { Schedule, ScheduleItem } from '../types';

/**
 * Apply `updates` to one item. completedAt is set when the item becomes
 * completed (kept if it already was) and cleared when the status moves
 * away from completed (undo / un-complete).
 */
export function applyItemUpdate(
  item: ScheduleItem,
  updates: Partial<ScheduleItem>,
  nowIso: string,
): ScheduleItem {
  const next: ScheduleItem = { ...item, ...updates, updatedAt: nowIso };
  if (updates.status !== undefined) {
    if (updates.status === 'completed') {
      next.completedAt = item.status === 'completed' && item.completedAt
        ? item.completedAt
        : updates.completedAt ?? nowIso;
    } else {
      delete next.completedAt;
    }
  }
  return next;
}

/** Update one item; only the schedule that holds it gets a new updatedAt. */
export function applyScheduleItemUpdate(
  schedules: Schedule[],
  itemId: string,
  updates: Partial<ScheduleItem>,
  nowIso: string,
): Schedule[] {
  let changed = false;
  const next = schedules.map(schedule => {
    if (!schedule.items.some(item => item.id === itemId)) return schedule;
    changed = true;
    return {
      ...schedule,
      items: schedule.items.map(item =>
        item.id === itemId ? applyItemUpdate(item, updates, nowIso) : item,
      ),
      updatedAt: nowIso,
    };
  });
  return changed ? next : schedules;
}

/** Remove one item; only the schedule that held it gets a new updatedAt. */
export function removeScheduleItemFrom(
  schedules: Schedule[],
  itemId: string,
  nowIso: string,
): Schedule[] {
  let changed = false;
  const next = schedules.map(schedule => {
    if (!schedule.items.some(item => item.id === itemId)) return schedule;
    changed = true;
    return { ...schedule, items: schedule.items.filter(item => item.id !== itemId), updatedAt: nowIso };
  });
  return changed ? next : schedules;
}

function spansOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const toMin = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };
  return toMin(startA) < toMin(endB) && toMin(endA) > toMin(startB);
}

/**
 * Put a removed item back on its date, keeping the same id.
 * Returns the original list when the id is already present or the slot overlaps.
 */
export function restoreScheduleItemTo(
  schedules: Schedule[],
  date: string,
  item: ScheduleItem,
  nowIso: string,
  childProfileId: string,
): Schedule[] {
  if (schedules.some(schedule => schedule.items.some(row => row.id === item.id))) {
    return schedules;
  }
  const existing = schedules.find(schedule => schedule.date === date);
  if (existing?.items.some(row => spansOverlap(item.startTime, item.endTime, row.startTime, row.endTime))) {
    return schedules;
  }
  const restored: ScheduleItem = { ...item, updatedAt: nowIso };
  if (existing) {
    return schedules.map(schedule =>
      schedule.id === existing.id
        ? { ...schedule, items: [...schedule.items, restored], updatedAt: nowIso }
        : schedule
    );
  }
  return [
    ...schedules,
    {
      id: `schedule-${date}`,
      userId: 'current-user',
      childProfileId,
      date,
      dateKind: 'local',
      items: [restored],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/** Copy of an item for another day: fresh, not completed. */
export function resetCopiedItem(
  item: ScheduleItem,
  id: string,
  scheduleId: string,
  nowIso: string,
): ScheduleItem {
  const { completedAt: _completedAt, ...rest } = item;
  return { ...rest, id, scheduleId, status: 'planned', createdAt: nowIso, updatedAt: nowIso };
}
