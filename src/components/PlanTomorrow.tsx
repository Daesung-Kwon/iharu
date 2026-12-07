/**
 * Plan tab 「내일」 chip. Opens the same tomorrow-prep sheet as Today.
 * No balance line and no second seal control live on this tab.
 * The sheet still calls the existing seal() when the child finishes prep.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { Activity } from '../types';
import { useActivity } from '../contexts/ActivityContext';
import { useSchedule } from '../contexts/ScheduleContext';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { usePlanDateToast } from '../hooks/usePlanDateToast';
import TomorrowSheet, { type TimeEditStart } from './TomorrowSheet';
import Toast from './Toast';
import { orderByUsage } from '../utils/activityPicker';
import { parseLocalDateString } from '../utils/dateUtils';
import { fromMinutes, timeEditSeed, timeEditUnchanged, type SpanItem } from '../utils/planList';
import { isSealed, seal, tomorrowKeyFrom, topActivities, isPlanTargetStale } from '../utils/planAhead';
import { getRate } from '../services/allowanceStore';
import { DEFAULT_ALLOWANCE_RATE } from '../utils/allowancePoints';
import { nextAppendStart, PLAN_DATE_CHANGED_TOAST_MS } from '../utils/tomorrowPlan';
import { PLAN_DATE_CHANGED_TOAST, requestPlanDateChangedToast } from '../utils/planDateToast';
import { consumePreviewOpen, subscribeUiEvent } from '../utils/uiPreview';

const PlanTomorrowContext = createContext<(() => void) | null>(null);

export function PlanTomorrowChip() {
  const open = useContext(PlanTomorrowContext);
  if (!open) return null;
  return (
    <Pressable
      testID="plan-tomorrow-chip"
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel="내일"
      style={styles.chip}
    >
      <Text style={styles.chipText}>내일</Text>
    </Pressable>
  );
}

export function PlanTomorrowProvider({ children }: { children: React.ReactNode }) {
  const navigation = useNavigation();
  const { activities } = useActivity();
  const {
    todayKey,
    schedules,
    getScheduleForDate,
    addScheduleItem,
    removeScheduleItem,
    updateScheduleItem,
    checkTimeConflict,
  } = useSchedule();
  const [open, setOpen] = useState(false);
  const [planTargetKey, setPlanTargetKey] = useState<string | null>(null);
  const [cards, setCards] = useState<Activity[]>([]);
  const [cardsReady, setCardsReady] = useState(false);
  const [rate, setRate] = useState(DEFAULT_ALLOWANCE_RATE);
  const [sealed, setSealed] = useState(false);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const tomorrowKey = tomorrowKeyFrom(todayKey);
  const sheetKey = open && planTargetKey ? planTargetKey : (tomorrowKey ?? todayKey);
  const sheetDate = parseLocalDateString(sheetKey);
  const sheetItems = getScheduleForDate(sheetDate)?.items ?? [];
  const pickerActivities = orderByUsage(activities, schedules);

  const close = () => {
    setOpen(false);
    setPlanTargetKey(null);
    setEditItemId(null);
  };
  const showToast = (message: string) => {
    setToastMessage(message);
    setToastVisible(true);
  };
  const onDismissed = usePlanDateToast(open, close, (message) => showToast(message));

  const openTomorrow = () => {
    const key = tomorrowKeyFrom(todayKey);
    if (!key) return;
    setPlanTargetKey(key);
    setCardsReady(false);
    setOpen(true);
    isSealed(key).then(setSealed).catch(() => setSealed(false));
    Promise.all([topActivities(3), getRate()])
      .then(([list, nextRate]) => {
        setCards(list);
        setRate(nextRate);
      })
      .catch(() => {})
      .finally(() => setCardsReady(true));
  };
  const openRef = useRef(openTomorrow);
  openRef.current = openTomorrow;

  useFocusEffect(useCallback(() => {
    if (!__DEV__) return undefined;
    const stop = subscribeUiEvent(name => {
      if (name !== 'open-tomorrow') return;
      consumePreviewOpen();
      openRef.current();
    });
    if (consumePreviewOpen()) openRef.current();
    return stop;
  }, []));

  useEffect(() => {
    if (!planTargetKey || !open) return;
    if (!isPlanTargetStale(planTargetKey, todayKey)) return;
    requestPlanDateChangedToast();
  }, [planTargetKey, todayKey, open]);

  const place = (activity: Activity) => {
    const duration = activity.durationMinutes > 0 ? activity.durationMinutes : 30;
    const start = nextAppendStart(
      sheetItems.map(item => ({ startTime: item.startTime, endTime: item.endTime })),
      duration,
    );
    if (start == null) return false;
    return addScheduleItem(sheetDate, activity, fromMinutes(start));
  };
  const remove = (activity: Activity) => {
    const matches = sheetItems.filter(item => (item.activityId ?? item.activity?.id) === activity.id);
    const last = matches[matches.length - 1];
    if (last) removeScheduleItem(last.id);
  };
  const editTime = (activityId: string): TimeEditStart | null => {
    const matches = sheetItems.filter(item => (item.activityId ?? item.activity?.id) === activityId);
    const last = matches[matches.length - 1];
    if (!last) return null;
    setEditItemId(last.id);
    const spans: SpanItem[] = sheetItems
      .filter(item => item.id !== last.id)
      .map(item => ({
        id: item.id,
        startTime: item.startTime,
        endTime: item.endTime,
        name: item.activity?.name,
      }));
    return { seed: timeEditSeed(last), spans };
  };
  const saveTime = (activity: Activity, time: string) => {
    const target = sheetItems.find(item => item.id === editItemId);
    if (!target) return false;
    const duration = activity.durationMinutes > 0 ? activity.durationMinutes : 30;
    const [hours, minutes] = time.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return false;
    const endMinutes = hours * 60 + minutes + duration;
    if (endMinutes > 24 * 60) return false;
    const endHours = Math.floor(endMinutes / 60);
    const endMins = endMinutes % 60;
    const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;
    if (timeEditUnchanged(target, time, endTime)) return true;
    if (checkTimeConflict(sheetDate, time, endTime, target.id)) return false;
    const kept = target.activity ?? activity;
    updateScheduleItem(target.id, {
      startTime: time,
      endTime,
      activity: { ...kept, durationMinutes: duration, id: target.activityId || kept.id },
    });
    return true;
  };
  const sealTomorrow = async () => {
    const ok = await seal(sheetKey, undefined, undefined, sheetItems);
    if (ok) {
      setSealed(true);
      setOpen(false);
    }
    return ok;
  };

  return (
    <PlanTomorrowContext.Provider value={openTomorrow}>
      {children}
      <TomorrowSheet
        visible={open}
        activities={cards}
        allActivities={pickerActivities}
        rate={rate}
        items={sheetItems}
        onClose={close}
        onPlace={place}
        onRemove={remove}
        onEditTime={editTime}
        onSaveTime={saveTime}
        onExitTime={() => setEditItemId(null)}
        onDismissed={onDismissed}
        onSeal={sealTomorrow}
        sealed={sealed}
        catalogReady={cardsReady}
        onCreateActivity={() => {
          close();
          navigation.navigate('Activities' as never);
        }}
      />
      <Toast
        message={toastMessage}
        visible={toastVisible}
        duration={PLAN_DATE_CHANGED_TOAST_MS}
        testID={toastMessage === PLAN_DATE_CHANGED_TOAST ? 'plan-date-toast' : undefined}
        onHide={() => setToastVisible(false)}
        bottomOffset={120}
      />
    </PlanTomorrowContext.Provider>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'center',
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
    paddingHorizontal: 16,
    marginTop: 8,
    borderRadius: 16,
    backgroundColor: BrandAccent.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.text,
  },
});
