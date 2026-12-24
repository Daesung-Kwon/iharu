/**
 * ScheduleContext
 * 일정 관련 전역 상태 관리
 */

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { msUntilNextLocalMidnight, rolloverSelectedDate } from '../utils/instantReward';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Schedule, ScheduleItem, Activity } from '../types';
import { getWeekdayDatesInWeek, migrateUtcSlicedScheduleDates, toLocalDateString } from '../utils/dateUtils';
import { filterEditableDays } from '../utils/planActions';
import { cancelActivityNotification, clearItemNotifications } from '../services/notificationService';
import { syncPlanAheadNotifications } from '../services/planAheadNotification';
import { KEYS, ensureSchema } from '../services/storage';
import { reconcilePlanSeals, type PlanSealSchedule } from '../utils/planAhead';
import { applyScheduleItemUpdate, removeScheduleItemFrom, resetCopiedItem, restoreScheduleItemTo } from '../utils/scheduleUpdates';

const createScheduleItemId = (): string =>
  `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// Saves run in order. A newer edit skips the seal reconcile of an older one,
// so a fast delete cannot be undone by the schedule it replaced.
let scheduleSaveGeneration = 0;
let scheduleSaveTail: Promise<void> = Promise.resolve();

/** Resolves when schedule saves already queued have finished. */
export function flushScheduleSaves(): Promise<void> {
  return scheduleSaveTail;
}

function findScheduleItem(schedules: Schedule[], itemId: string): { date: string; item: ScheduleItem; items: ScheduleItem[] } | null {
  for (const schedule of schedules) {
    const item = schedule.items.find(row => row.id === itemId);
    if (item) return { date: schedule.date, item, items: schedule.items };
  }
  return null;
}

interface CopyScheduleOptions {
  overwrite?: boolean;
}

interface ScheduleContextType {
  // State
  schedules: Schedule[];
  selectedDate: Date;
  selectedChildProfileId: string | null;
  /** Local 'YYYY-MM-DD' of today; changes at midnight / on return from background. */
  todayKey: string;
  /** Re-read the clock now. The midnight timer waits an extra second. */
  refreshTodayKey: () => void;

  // Actions
  setSelectedDate: (date: Date) => void;
  setSelectedChildProfileId: (id: string | null) => void;
  getScheduleForDate: (date: Date) => Schedule | null;
  addScheduleItem: (
    date: Date,
    activity: Activity,
    startTime: string,
    options?: { weekdays?: boolean }
  ) => boolean;
  updateScheduleItem: (itemId: string, updates: Partial<ScheduleItem>) => void;
  removeScheduleItem: (itemId: string) => void;
  /** Put a just-removed item back with the same id. False when the slot is taken. */
  restoreScheduleItem: (date: Date, item: ScheduleItem) => boolean;
  removeAllScheduleItems: (date: Date) => void;
  checkTimeConflict: (date: Date, startTime: string, endTime: string, excludeItemId?: string) => boolean;
  copyScheduleToDate: (sourceDate: Date, targetDate: Date, options?: CopyScheduleOptions) => boolean;
  resetSchedules: () => void; // 데이터 초기화용
  reloadFromStorage: () => Promise<Schedule[]>;
}

const ScheduleContext = createContext<ScheduleContextType | undefined>(undefined);

export const ScheduleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedChildProfileId, setSelectedChildProfileId] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [todayKey, setTodayKey] = useState(() => toLocalDateString(new Date()));
  const todayKeyRef = useRef(todayKey);

  // Day rollover: at local midnight (timer) and when the app comes back from
  // the background. A screen that was on the old today follows to the new one.
  // The timer fires a second after midnight; refreshTodayKey reads the clock now.
  const refreshTodayKey = useCallback(() => {
    const now = new Date();
    const prev = todayKeyRef.current;
    const next = toLocalDateString(now);
    if (next === prev) return;
    todayKeyRef.current = next;
    setTodayKey(next);
    setSelectedDate(current => rolloverSelectedDate(current, prev, now) ?? current);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => { refreshTodayKey(); arm(); }, msUntilNextLocalMidnight(new Date()) + 1000);
    };
    arm();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshTodayKey();
        clearTimeout(timer);
        arm();
      }
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [refreshTodayKey]);

  const reloadFromStorage = useCallback(async (): Promise<Schedule[]> => {
    try {
      await ensureSchema();
      const stored = await AsyncStorage.getItem(KEYS.SCHEDULES);
      if (stored) {
        const parsed: Schedule[] = JSON.parse(stored);
        const migrated = migrateUtcSlicedScheduleDates(parsed);
        console.log('Schedules loaded from storage:', migrated.length);
        setSchedules(migrated);
        if (migrated !== parsed) {
          await AsyncStorage.setItem(KEYS.SCHEDULES, JSON.stringify(migrated));
        }
        return migrated;
      }
      setSchedules([]);
      return [];
    } catch (error) {
      console.error('Failed to load schedules:', error);
      return [];
    }
  }, []);

  useEffect(() => {
    const loadSchedules = async () => {
      await reloadFromStorage();
      setIsLoaded(true);
    };

    loadSchedules();
  }, [reloadFromStorage]);

  // 20:30 "내일 준비하기". Schema has already run by the time schedules are loaded.
  useEffect(() => {
    if (!isLoaded) return;
    syncPlanAheadNotifications().catch(error => console.error('내일 준비 알림 동기화 실패:', error));
  }, [isLoaded]);

  // Foreground recheck: read permission and reconcile. `sync` never prompts.
  // A grant plus stored intent schedules; a revoke cancels plan-ahead only.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      syncPlanAheadNotifications().catch(error => console.error('내일 준비 알림 동기화 실패:', error));
    });
    return () => sub.remove();
  }, []);

  // 일정 변경 시 AsyncStorage에 저장한 뒤, 봉인된 날의 장부를 맞춘다.
  useEffect(() => {
    if (!isLoaded) return;
    const ticket = ++scheduleSaveGeneration;
    const pending: PlanSealSchedule[] = schedules;
    const run = scheduleSaveTail.then(async () => {
      try {
        await AsyncStorage.setItem(KEYS.SCHEDULES, JSON.stringify(pending));
        console.log('Schedules saved to storage:', pending.length);
      } catch (error) {
        console.error('Failed to save schedules:', error);
        return;
      }
      if (ticket !== scheduleSaveGeneration) return;
      try {
        await reconcilePlanSeals(pending);
      } catch (error) {
        console.error('내일 준비 장부 맞추기 실패:', error);
      }
    });
    scheduleSaveTail = run.then(() => {}, () => {});
  }, [schedules, isLoaded]);

  const getScheduleForDate = useCallback((date: Date): Schedule | null => {
    const dateString = toLocalDateString(date);
    return schedules.find(s => s.date === dateString) || null;
  }, [schedules]);

  // 시간 중복 체크 함수
  const checkTimeConflict = useCallback((
    date: Date,
    startTime: string,
    endTime: string,
    excludeItemId?: string
  ): boolean => {
    const dateString = toLocalDateString(date);
    const schedule = schedules.find(s => s.date === dateString);
    if (!schedule) return false;

    const [startHours, startMins] = startTime.split(':').map(Number);
    const [endHours, endMins] = endTime.split(':').map(Number);
    const newStart = startHours * 60 + startMins;
    const newEnd = endHours * 60 + endMins;

    return schedule.items.some(item => {
      if (excludeItemId && item.id === excludeItemId) return false;
      
      const [itemStartHours, itemStartMins] = item.startTime.split(':').map(Number);
      const [itemEndHours, itemEndMins] = item.endTime.split(':').map(Number);
      const itemStart = itemStartHours * 60 + itemStartMins;
      const itemEnd = itemEndHours * 60 + itemEndMins;

      // 겹치는지 체크
      return (newStart < itemEnd && newEnd > itemStart);
    });
  }, [schedules]);

  const addScheduleItem = useCallback((
    date: Date,
    activity: Activity,
    startTime: string,
    options?: { weekdays?: boolean }
  ) => {
    const [hours, minutes] = startTime.split(':').map(Number);
    const startMinutes = hours * 60 + minutes;
    const endMinutes = startMinutes + activity.durationMinutes;
    const endHours = Math.floor(endMinutes / 60);
    const endMins = endMinutes % 60;
    const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;

    if (checkTimeConflict(date, startTime, endTime)) {
      return false;
    }

    // 월~금 반복 skips days that are already over (past days are read-only).
    const targets = options?.weekdays ? filterEditableDays(getWeekdayDatesInWeek(date)) : [date];
    const nowIso = new Date().toISOString();

    setSchedules(prev => {
      let next = prev;
      for (const target of targets) {
        const dateString = toLocalDateString(target);
        const existing = next.find(s => s.date === dateString);
        const items = existing?.items ?? [];
        const conflict = items.some(item => {
          const [itemStartHours, itemStartMins] = item.startTime.split(':').map(Number);
          const [itemEndHours, itemEndMins] = item.endTime.split(':').map(Number);
          const itemStart = itemStartHours * 60 + itemStartMins;
          const itemEnd = itemEndHours * 60 + itemEndMins;
          return startMinutes < itemEnd && endMinutes > itemStart;
        });
        if (conflict) continue;

        const newItem: ScheduleItem = {
          id: createScheduleItemId(),
          scheduleId: `schedule-${dateString}`,
          activityId: activity.id,
          activity,
          startTime,
          endTime,
          status: 'planned',
          orderIndex: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        if (existing) {
          next = next.map(schedule =>
            schedule.id === existing.id
              ? { ...schedule, items: [...schedule.items, newItem], updatedAt: nowIso }
              : schedule
          );
        } else {
          next = [
            ...next,
            {
              id: `schedule-${dateString}`,
              userId: 'current-user',
              childProfileId: selectedChildProfileId || 'default',
              date: dateString,
              dateKind: 'local',
              items: [newItem],
              createdAt: nowIso,
              updatedAt: nowIso,
            },
          ];
        }
      }
      return next;
    });
    return true;
  }, [selectedChildProfileId, checkTimeConflict]);

  const updateScheduleItem = useCallback((itemId: string, updates: Partial<ScheduleItem>) => {
    if (updates.status === 'completed' || updates.status === 'skipped') {
      void cancelActivityNotification(itemId);
    }
    const nowIso = new Date().toISOString();
    // Only the schedule that holds the item is touched (was: every schedule's updatedAt).
    setSchedules(prev => {
      const next = applyScheduleItemUpdate(prev, itemId, updates, nowIso);
      if (updates.status === 'completed') {
        const before = findScheduleItem(prev, itemId);
        const after = findScheduleItem(next, itemId);
        if (before && after && before.item.status !== 'completed' && after.item.status === 'completed') {
          const completedIds = after.items.filter(item => item.status === 'completed').map(item => item.id);
          void import('../services/allowanceStore')
            .then(mod => mod.accrueCompletion(after.date, completedIds))
            .catch(error => console.error('용돈 적립 실패:', error));
        }
      }
      return next;
    });
  }, []);

  const removeScheduleItem = useCallback((itemId: string) => {
    void clearItemNotifications([itemId]);
    setSchedules(prev => removeScheduleItemFrom(prev, itemId, new Date().toISOString()));
  }, []);

  const restoreScheduleItem = useCallback((date: Date, item: ScheduleItem) => {
    const current = schedulesRef.current;
    if (current.some(schedule => schedule.items.some(row => row.id === item.id))) {
      return true;
    }
    const dateString = toLocalDateString(date);
    const next = restoreScheduleItemTo(
      current,
      dateString,
      item,
      new Date().toISOString(),
      selectedChildProfileId || 'default',
    );
    if (next === current) return false;
    schedulesRef.current = next;
    setSchedules(next);
    return true;
  }, [selectedChildProfileId]);

  const removeAllScheduleItems = useCallback((date: Date) => {
    const dateString = toLocalDateString(date);
    const ids = schedules.find(s => s.date === dateString)?.items.map(item => item.id) ?? [];
    if (ids.length > 0) {
      void clearItemNotifications(ids);
    }
    setSchedules(prev =>
      prev.map(schedule =>
        schedule.date === dateString
          ? { ...schedule, items: [], updatedAt: new Date().toISOString() }
          : schedule
      )
    );
  }, [schedules]);

  const copyScheduleToDate = useCallback((
    sourceDate: Date,
    targetDate: Date,
    options?: CopyScheduleOptions
  ): boolean => {
    const sourceDateString = toLocalDateString(sourceDate);
    const targetDateString = toLocalDateString(targetDate);
    const overwrite = options?.overwrite === true;

    const sourceSchedule = schedules.find(s => s.date === sourceDateString);
    if (!sourceSchedule || sourceSchedule.items.length === 0) {
      return false;
    }

    const targetSchedule = schedules.find(s => s.date === targetDateString);
    if (targetSchedule && targetSchedule.items.length > 0 && !overwrite) {
      return false;
    }

    if (overwrite && targetSchedule && targetSchedule.items.length > 0) {
      void clearItemNotifications(targetSchedule.items.map(item => item.id));
    }

    const now = new Date().toISOString();
    const targetId = targetSchedule?.id ?? `schedule-${targetDateString}`;
    const copiedItems: ScheduleItem[] = sourceSchedule.items.map(item =>
      resetCopiedItem(item, createScheduleItemId(), targetId, now),
    );

    setSchedules(prev => {
      if (targetSchedule) {
        return prev.map(schedule =>
          schedule.date === targetDateString
            ? { ...schedule, items: copiedItems, dateKind: 'local', updatedAt: now }
            : schedule
        );
      }

      const newSchedule: Schedule = {
        id: targetId,
        userId: sourceSchedule.userId,
        childProfileId: sourceSchedule.childProfileId,
        date: targetDateString,
        dateKind: 'local',
        items: copiedItems,
        createdAt: now,
        updatedAt: now,
      };
      return [...prev, newSchedule];
    });
    return true;
  }, [schedules]);

  const resetSchedules = useCallback(() => {
    setSchedules([]);
  }, []);

  return (
    <ScheduleContext.Provider
      value={{
        schedules,
        selectedDate,
        selectedChildProfileId,
        todayKey,
        refreshTodayKey,
        setSelectedDate,
        setSelectedChildProfileId,
        getScheduleForDate,
        addScheduleItem,
        updateScheduleItem,
        removeScheduleItem,
        restoreScheduleItem,
        removeAllScheduleItems,
        checkTimeConflict,
        copyScheduleToDate,
        resetSchedules,
        reloadFromStorage,
      }}
    >
      {children}
    </ScheduleContext.Provider>
  );
};

export const useSchedule = () => {
  const context = useContext(ScheduleContext);
  if (!context) {
    throw new Error('useSchedule must be used within ScheduleProvider');
  }
  return context;
};


