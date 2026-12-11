/**
 * 오늘의 일정 화면 (대시보드)
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React, { useState, useEffect, useCallback, useRef, useReducer, useSyncExternalStore } from 'react';
import { View, Text, StyleSheet, Pressable, Alert, Platform, Linking, AppState, Animated, Modal } from 'react-native';
import Reanimated, { Easing, Keyframe, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Activity, MainTabParamList } from '../types';
import ScreenContainer from '../components/ScreenContainer';
import { confirmCopyToToday } from '../utils/planActions';
import { MaterialIcons } from '@expo/vector-icons';
import { useSchedule } from '../contexts/ScheduleContext';
import TodayScheduleItem from '../components/TodayScheduleItem';
import CelebrationModal from '../components/CelebrationModal';
import HorizontalDatePicker from '../components/HorizontalDatePicker';
import WeekStrip from '../components/WeekStrip';
import TodayCollapsingHeader from '../components/TodayCollapsingHeader';
import TomorrowSheet from '../components/TomorrowSheet';
import AddActivitySheet from '../components/AddActivitySheet';
import AllowanceHistorySheet from '../components/AllowanceHistorySheet';
import { useActivity } from '../contexts/ActivityContext';
import { getItemStatus, getNextActivity, getCurrentActivity, getMinutesUntil, formatRemainingTime } from '../utils/timeUtils';
import { calculateDayStats, isToday, isPast, isFuture } from '../utils/statsUtils';
import { parseLocalDateString, toLocalDateString } from '../utils/dateUtils';
import { playCompleteFeedback } from '../utils/feedback';
import { DAY_DONE_QUIET_MESSAGE, dayDoneMoment, feedbackForToggle } from '../utils/instantReward';
import ProgressFill from '../components/ProgressFill';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KEYS } from '../services/storageKeys';
import { getLockedItemToast, getUndoStatus, planToggleComplete } from '../utils/completionLogic';
import ActivityIcon from '../components/ActivityIcon';
import IconTile from '../components/IconTile';
import { uiGlyph } from '../constants/activityIcons';
import Toast from '../components/Toast';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { contentColumnStyle, getClayShadow, MIN_TOUCH_TARGET, useLayout } from '../hooks/useLayout';
import { MODAL_SUPPORTED_ORIENTATIONS } from '../constants/modalStyle';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useCollapsingHeader } from '../hooks/useCollapsingHeader';
import { useAppUpdateBlocker } from '../hooks/useAppUpdateBlocker';
import {
  BALANCE_LINE_HEIGHT,
  BALANCE_LINE_MARGIN,
  TODAY_ACCESSORY_FADE_AT,
  TODAY_DATE_PICKER_MARGIN_TOP,
  todayCollapseDistance,
  todayCollapsingMetrics,
  todayCompactTitle,
  todayCompactTitleSize,
  todayCompletionColor,
  todayCompletionLabel,
  todayLargeTitle,
  todayListPadding,
  todayScrollContentMinHeight,
  todayShowsCompletion,
  todayUsesWideAccessory,
} from './todayHeader';
import {
  getNotificationPermissionStatus,
  requestNotificationPermissions,
  loadNotificationSettings,
  saveNotificationSettings,
  scheduleActivityNotification,
  rescheduleUpcomingNotifications,
  cancelActivityNotification,
  loadNotificationLeadMinutes,
} from '../services/notificationService';
import { orderByUsage } from '../utils/activityPicker';
import { fromMinutes, timeEditSeed, timeEditUnchanged } from '../utils/planList';
import { isSealed, loadPlanSealed, seal, subscribePlanSeals, tomorrowKeyFrom, topActivities } from '../utils/planAhead';
import { registerOpenTomorrow, takeTomorrowReturn } from '../utils/openTomorrow';
import { remainingFirst } from '../utils/todayOrder';
import { todayWideColumnStyle } from './todayHeader';
import {
  guardPlanClock,
  prepSheetHost,
  prepSheetReducer,
  PREP_PANEL_OPACITY,
  runPrepRolloverEffect,
} from '../utils/prepSheet';
import { getBalance, getRate, subscribeLedger } from '../services/allowanceStore';
import { DEFAULT_ALLOWANCE_RATE } from '../utils/allowancePoints';
import { parseAllowanceLedger, type AllowanceEntry } from '../utils/allowanceLedger';
import {
  PLAN_DATE_CHANGED_TOAST_MS,
  REWARD_COPY,
  balanceLine,
  liveSealItemCount,
  nextAppendStart,
  sealedCardCount,
  showTodayAllowanceRow,
  storedSealItemCount,
  tomorrowPrepSurface,
} from '../utils/tomorrowPlan';
import { PLAN_DATE_CHANGED_TOAST, requestPlanDateChangedToast } from '../utils/planDateToast';
import { consumePreviewOpen, getUiPreview, previewCapActivities, subscribeUiEvent, subscribeUiPreview } from '../utils/uiPreview';
import { usePlanDateToast } from '../hooks/usePlanDateToast';

/** One entrance. No repeat. Omitted when Reduce Motion is on. */
const tomorrowCardEnter = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ scale: 0.97 }],
  },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(280).reduceMotion(ReduceMotion.System);

export default function TodayScreen() {
  const {
    width,
    isCompact,
    isLandscape,
    space,
    titleSize,
    dateCardWidth,
    tabBarOffset,
    scrollEndPadding,
    insets,
    cardPad,
    cardRadius,
    isPhone,
    isSmallPhone,
    showDatePicker,
  } = useLayout();
  const clayShadow = getClayShadow(isCompact);
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const {
    selectedDate,
    setSelectedDate,
    getScheduleForDate,
    updateScheduleItem,
    checkTimeConflict,
    schedules,
    copyScheduleToDate,
    addScheduleItem,
    removeScheduleItem,
    todayKey,
    refreshTodayKey,
  } = useSchedule();
  const { activities } = useActivity();
  // Day the all-done celebration last showed; the modal shows once per day.
  const lastCelebratedRef = useRef<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEYS.LAST_CELEBRATED_DAY).then(v => { lastCelebratedRef.current = v; }).catch(() => {});
  }, []);
  const selectedSchedule = getScheduleForDate(selectedDate);
  const scheduleItems = selectedSchedule?.items || [];
  const [showCelebration, setShowCelebration] = useState(false);
  useAppUpdateBlocker('celebration', showCelebration);
  const celebrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ad sits in layout flow; 0 until the banner has actually loaded (or failed → null).
  const [currentTime, setCurrentTime] = useState(new Date());
  const [notifications, setNotifications] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [toastActionLabel, setToastActionLabel] = useState<string | undefined>();
  const toastActionRef = useRef<(() => void) | undefined>(undefined);
  const [tomorrowSealed, setTomorrowSealed] = useState<boolean | null>(null);
  const [sealedItemCount, setSealedItemCount] = useState<number | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [ledgerCount, setLedgerCount] = useState<number | null>(null);
  const [toastDuration, setToastDuration] = useState(2000);
  const [litId, setLitId] = useState<string | null>(null);
  useEffect(() => {
    if (!litId) return;
    const timer = setTimeout(() => setLitId(null), 1200);
    return () => clearTimeout(timer);
  }, [litId]);
  const uiPreview = useSyncExternalStore(subscribeUiPreview, getUiPreview, getUiPreview);
  const [sheet, dispatchSheet] = useReducer(prepSheetReducer, null);
  const sheetRequestCloseRef = useRef<() => void>(() => {});
  const tomorrowLiveRef = useRef<{ activityId?: string; activity?: { id?: string } }[]>([]);
  const openTomorrowRef = useRef<() => void>(() => {});
  useEffect(() => registerOpenTomorrow(() => openTomorrowRef.current()), []);
  // Opened from 계획: closing the sheet takes the user straight back there.
  const prevSheetRef = useRef(sheet);
  useEffect(() => {
    const was = prevSheetRef.current;
    prevSheetRef.current = sheet;
    if (was && !sheet) {
      const back = takeTomorrowReturn();
      if (back) navigation.navigate(back);
    }
  }, [sheet]);
  const tomorrowOpen = sheet?.kind === 'tomorrow';
  const timeOpen = sheet?.kind === 'time';
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<AllowanceEntry[]>([]);
  const historyOpenRef = useRef(false);
  historyOpenRef.current = historyOpen;
  const [tomorrowCards, setTomorrowCards] = useState<Activity[]>([]);
  const [cardsReady, setCardsReady] = useState(false);
  const [allowanceRate, setAllowanceRate] = useState(DEFAULT_ALLOWANCE_RATE);
  const reanimatedReduceMotion = useReducedMotion();
  const accessibilityReduceMotion = useReduceMotion();
  const reduceMotion = reanimatedReduceMotion || accessibilityReduceMotion;
  const modeSlide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(modeSlide, {
      toValue: timeOpen ? 1 : 0,
      duration: reduceMotion ? 180 : 220,
      useNativeDriver: true,
    }).start();
  }, [timeOpen, reduceMotion, modeSlide]);
  const [planTargetKey, setPlanTargetKey] = useState<string | null>(null);
  const editItemId = sheet?.kind === 'time' ? sheet.itemId : null;
  const tomorrowDate = parseLocalDateString(todayKey);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowKey = toLocalDateString(tomorrowDate);
  const sheetKey = (tomorrowOpen || timeOpen) && planTargetKey ? planTargetKey : tomorrowKey;
  const sheetDate = parseLocalDateString(sheetKey);
  useAppUpdateBlocker('tomorrow-plan', tomorrowOpen || timeOpen);
  useAppUpdateBlocker('allowance-history', historyOpen);

  const selectedDateString = toLocalDateString(selectedDate);
  const isViewingToday = isToday(selectedDateString);
  const isViewingPast = isPast(selectedDateString);
  const isViewingFuture = isFuture(selectedDateString);
  const dayStats = calculateDayStats(selectedSchedule);
  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;

  useEffect(() => {
    const initializeApp = async () => {
      const savedSettings = await loadNotificationSettings();
      setNotifications(savedSettings);
    };

    initializeApp();
  }, []);

  const rescheduleNotifications = useCallback(async () => {
    const permStatus = await getNotificationPermissionStatus();
    if (permStatus !== 'granted') return;
    const savedSettings = await loadNotificationSettings();
    setNotifications(savedSettings);
    await rescheduleUpcomingNotifications(schedulesRef.current, savedSettings);
  }, []);

  useFocusEffect(
    useCallback(() => {
      rescheduleNotifications();
      setCurrentTime(new Date());
      let alive = true;
      isSealed(tomorrowKey)
        .then(value => { if (alive) setTomorrowSealed(value); })
        .catch(() => { if (alive) setTomorrowSealed(false); });
      loadPlanSealed()
        .then(file => {
          if (!alive) return;
          setSealedItemCount(storedSealItemCount(file.dates, tomorrowKey, tomorrowLiveRef.current));
        })
        .catch(() => { if (alive) setSealedItemCount(null); });
      getBalance()
        .then(value => { if (alive) setBalance(value); })
        .catch(() => { if (alive) setBalance(0); });
      AsyncStorage.getItem(KEYS.ALLOWANCE_LEDGER)
        .then(raw => { if (alive) setLedgerCount(parseAllowanceLedger(raw).length); })
        .catch(() => { if (alive) setLedgerCount(null); });
      getRate()
        .then(value => { if (alive) setAllowanceRate(value); })
        .catch(() => {});
      return () => { alive = false; };
    }, [rescheduleNotifications, tomorrowKey])
  );

  // A delete on the plan tab can unseal tomorrow and correct the ledger
  // while this screen stays mounted. Re-read the stored item count in the
  // same refresh so "내일 준비 끝, N개" does not keep the previous N.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      isSealed(tomorrowKey)
        .then(value => { if (alive) setTomorrowSealed(value); })
        .catch(() => { if (alive) setTomorrowSealed(false); });
      loadPlanSealed()
        .then(file => {
          if (!alive) return;
          setSealedItemCount(storedSealItemCount(file.dates, tomorrowKey, tomorrowLiveRef.current));
        })
        .catch(() => { if (alive) setSealedItemCount(null); });
      getBalance()
        .then(value => { if (alive) setBalance(value); })
        .catch(() => {});
      AsyncStorage.getItem(KEYS.ALLOWANCE_LEDGER)
        .then(raw => { if (alive) setLedgerCount(parseAllowanceLedger(raw).length); })
        .catch(() => { if (alive) setLedgerCount(null); });
    };
    return subscribePlanSeals(refresh);
  }, [tomorrowKey]);

  // Completion pays inside the schedule update and does not seal or unseal.
  // The balance line and the open history list follow that write.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      getBalance()
        .then(value => { if (alive) setBalance(value); })
        .catch(() => {});
      AsyncStorage.getItem(KEYS.ALLOWANCE_LEDGER)
        .then(raw => { if (alive) setLedgerCount(parseAllowanceLedger(raw).length); })
        .catch(() => { if (alive) setLedgerCount(null); });
      if (!historyOpenRef.current) return;
      AsyncStorage.getItem(KEYS.ALLOWANCE_LEDGER)
        .then(raw => { if (alive) setHistory(parseAllowanceLedger(raw).slice(-5).reverse()); })
        .catch(() => {});
    };
    return subscribeLedger(refresh);
  }, []);

  useEffect(() => {
    const result = runPrepRolloverEffect(
      { sheet, targetKey: planTargetKey, todayKey },
      () => dispatchSheet({ type: 'rollover' }),
      () => setPlanTargetKey(null),
    );
    if (result.closed) requestPlanDateChangedToast();
  }, [planTargetKey, todayKey, sheet]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        rescheduleNotifications();
      }
    });
    return () => sub.remove();
  }, [rescheduleNotifications]);

  // 매분 현재 시간 업데이트
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // 1분마다 업데이트

    return () => clearInterval(interval);
  }, []);

  // 시간순 정렬
  const sortedItems = [...scheduleItems].sort((a, b) => {
    const [aHours, aMins] = a.startTime.split(':').map(Number);
    const [bHours, bMins] = b.startTime.split(':').map(Number);
    return (aHours * 60 + aMins) - (bHours * 60 + bMins);
  });

  const totalItems = scheduleItems.length;
  const completedItems = scheduleItems.filter(item => item.status === 'completed').length;
  const progressPercentage = totalItems > 0 ? (completedItems / totalItems) * 100 : 0;
  const allCompleted = totalItems > 0 && completedItems === totalItems;

  // 현재/다음 활동
  const currentActivity = getCurrentActivity(scheduleItems, currentTime);
  const nextActivity = getNextActivity(scheduleItems, currentTime);

  // Celebration is triggered by the completing action itself (button or swipe,
  // see planToggleComplete) so both paths behave the same and it never fires
  // twice or just from opening an already-finished day. Here we only close it
  // (and cancel a pending open) when the day is no longer fully completed.
  useEffect(() => {
    if (!allCompleted) {
      if (celebrationTimerRef.current) {
        clearTimeout(celebrationTimerRef.current);
        celebrationTimerRef.current = null;
      }
      setShowCelebration(false);
    }
  }, [allCompleted]);

  useEffect(() => () => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
  }, []);

  // Midnight rollover: a celebration from yesterday must not linger.
  useEffect(() => {
    if (celebrationTimerRef.current) {
      clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = null;
    }
    setShowCelebration(false);
    setCurrentTime(new Date());
  }, [todayKey]);



  const showToast = (
    message: string,
    action?: { label: string; onPress: () => void },
    duration = 2000,
  ) => {
    setToastMessage(message);
    setToastActionLabel(action?.label);
    toastActionRef.current = action?.onPress;
    setToastDuration(action ? 4000 : duration);
    setToastVisible(true);
  };
  const closeTomorrowSheet = () => {
    dispatchSheet({ type: 'rollover' });
    setPlanTargetKey(null);
  };
  const onTomorrowDismissed = usePlanDateToast(
    sheet != null,
    closeTomorrowSheet,
    (message) => showToast(message, undefined, PLAN_DATE_CHANGED_TOAST_MS),
  );

  const handleToggleComplete = (
    itemId: string,
    source: 'button' | 'swipe' = 'button',
  ) => {
    const plan = planToggleComplete(scheduleItems, itemId, source);
    if (!plan) return;

    updateScheduleItem(itemId, { status: plan.nextStatus });

    if (plan.haptic) {
      playCompleteFeedback(feedbackForToggle(plan.nextStatus === 'completed', plan.completesDay));
    }
    if (plan.undoToast) {
      // Undo writes the explicit pre-swipe status. It must not call
      // handleToggleComplete again: that closure holds this render's
      // scheduleItems, where the item is still un-completed, so it would
      // "toggle" it to completed again.
      const undoStatus = getUndoStatus(plan);
      showToast('완료했어요', {
        label: '취소',
        onPress: () => updateScheduleItem(itemId, { status: undoStatus }),
      });
    }
    const moment = plan.celebrate
      ? dayDoneMoment({
        completesDay: plan.completesDay,
        isToday: isViewingToday,
        today: todayKey,
        lastCelebratedDay: lastCelebratedRef.current,
      })
      : 'none';
    if (moment === 'quiet') {
      // Already celebrated today (undo, then checked again): a calm line only.
      showToast(DAY_DONE_QUIET_MESSAGE);
    }
    if (moment === 'celebrate') {
      lastCelebratedRef.current = todayKey;
      AsyncStorage.setItem(KEYS.LAST_CELEBRATED_DAY, todayKey).catch(() => {});
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
      // Short delay so the swipe row / checkbox animation settles first.
      celebrationTimerRef.current = setTimeout(() => {
        celebrationTimerRef.current = null;
        setShowCelebration(true);
      }, 300);
    }
  };

  const handleToggleNotification = async (itemId: string) => {
    const item = scheduleItems.find(i => i.id === itemId);
    if (!item) return;

    const newEnabled = !notifications[itemId];

    // 알림 ON: 먼저 권한 확인/요청
    if (newEnabled) {
      const permStatus = await getNotificationPermissionStatus();
      if (permStatus !== 'granted') {
        const granted = await requestNotificationPermissions();
        if (!granted) {
          Alert.alert(
            '알림 권한 필요',
            '알림을 사용하려면 설정에서 권한을 허용해주세요.',
            [
              { text: '취소', style: 'cancel' },
              { text: '설정 열기', onPress: () => Linking.openSettings() },
            ]
          );
          return;
        }
      }
    }

    const updatedNotifications = {
      ...notifications,
      [itemId]: newEnabled,
    };

    if (newEnabled) {
      const result = await scheduleActivityNotification(item, true, selectedDate);
      if (result === 'scheduled') {
        setNotifications(updatedNotifications);
        await saveNotificationSettings(updatedNotifications);
        const lead = await loadNotificationLeadMinutes();
        showToast(
          lead === 0
            ? `${item.activity?.name || '활동'} 시작 시간에 알림을 보내드릴게요`
            : `${item.activity?.name || '활동'} ${lead}분 전에 알림을 보내드릴게요`
        );
        return;
      }
      if (result === 'master_off') {
        setNotifications(updatedNotifications);
        await saveNotificationSettings(updatedNotifications);
        showToast('설정에서 알림을 켜면 예약됩니다');
        return;
      }
      if (result === 'past') {
        showToast('이미 지난 시간이라 알림을 예약하지 않았어요');
        return;
      }
      showToast('알림을 예약하지 못했어요');
      return;
    }

    setNotifications(updatedNotifications);
    await saveNotificationSettings(updatedNotifications);
    await cancelActivityNotification(itemId);
    showToast('알림이 해제되었어요');
  };

  const handleGoToToday = () => {
    setSelectedDate(new Date());
    setShowCelebration(false);
  };

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    setShowCelebration(false);
  };

  const handleCopyToToday = () => {
    const today = new Date();
    confirmCopyToToday({
      alert: Alert.alert,
      date: selectedDate,
      todayHasItems: (getScheduleForDate(today)?.items.length ?? 0) > 0,
      onCopy: (overwrite) => {
        if (copyScheduleToDate(selectedDate, today, { overwrite })) {
          setSelectedDate(today);
          showToast('오늘로 복사했어요');
        } else {
          showToast('일정을 복사하지 못했어요');
        }
      },
    });
  };

  // Weekly promise is off. The card is hidden; stored promises stay in backup.
  const showPromise = false;
  const ledgerCountForRow = __DEV__ && uiPreview.ledger === 'empty'
    ? 0
    : __DEV__ && uiPreview.ledger === 'zero'
      ? 1
      : ledgerCount;
  const balanceForRow = __DEV__ && uiPreview.ledger === 'zero' ? 0 : balance;
  const showBalance = isViewingToday && showTodayAllowanceRow(ledgerCountForRow);
  const todayItems = getScheduleForDate(parseLocalDateString(todayKey))?.items ?? [];
  const tomorrowItems = getScheduleForDate(tomorrowDate)?.items ?? [];
  const sealedCount = tomorrowSealed == null
    ? null
    : tomorrowSealed
      ? sealedCardCount(true, sealedItemCount, liveSealItemCount(tomorrowItems))
      : 0;
  const liveTomorrowPrep = !isViewingToday || sealedCount == null
    ? 'hidden'
    : tomorrowPrepSurface({ now: currentTime, todayItems, sealedCount });
  const tomorrowPrep = __DEV__ && uiPreview.surface !== 'live' ? uiPreview.surface : liveTomorrowPrep;
  const lineCount = __DEV__ && uiPreview.surface === 'line'
    ? (sealedCount != null && sealedCount >= 2 ? sealedCount : 3)
    : sealedCount;
  const sealedStatus = lineCount != null && lineCount >= 2
    ? REWARD_COPY.sealedLine(lineCount)
    : '';
  tomorrowLiveRef.current = tomorrowItems;
  const sheetItems = getScheduleForDate(sheetDate)?.items ?? [];
  const pickerActivities = orderByUsage(activities, schedules);
  const devSheet = __DEV__ ? uiPreview.sheet : 'live';
  const capActivities = devSheet === 'over-cap' || devSheet === 'sealed-read' ? previewCapActivities() : [];
  const balanceLabel = balanceForRow == null ? REWARD_COPY.balancePrefix : balanceLine(balanceForRow);
  const tomorrowHint = REWARD_COPY.tomorrowReward(allowanceRate);
  const openTomorrow = () => {
    const key = tomorrowKeyFrom(todayKey);
    if (!key) return;
    setPlanTargetKey(key);
    setCardsReady(false);
    dispatchSheet({ type: 'open-tomorrow' });
    Promise.all([topActivities(3), getRate()])
      .then(([list, rate]) => {
        setTomorrowCards(list);
        setAllowanceRate(rate);
      })
      .catch(() => {})
      .finally(() => setCardsReady(true));
  };
  openTomorrowRef.current = openTomorrow;
  const abortIfDateRolled = () => {
    const guard = guardPlanClock({ targetKey: sheetKey, screenTodayKey: todayKey });
    if (guard.ok) return false;
    refreshTodayKey();
    requestPlanDateChangedToast();
    return true;
  };
  const placeTomorrow = (activity: Activity): boolean | 'date-rolled' => {
    if (abortIfDateRolled()) return 'date-rolled';
    const duration = activity.durationMinutes > 0 ? activity.durationMinutes : 30;
    const start = nextAppendStart(
      sheetItems.map(item => ({ startTime: item.startTime, endTime: item.endTime })),
      duration,
    );
    if (start == null) return false;
    return addScheduleItem(sheetDate, activity, fromMinutes(start));
  };
  const unplaceTomorrow = (activity: Activity) => {
    if (abortIfDateRolled()) return;
    const matches = sheetItems.filter(item => (item.activityId ?? item.activity?.id) === activity.id);
    const last = matches[matches.length - 1];
    if (last) removeScheduleItem(last.id);
  };
  const openTimeEdit = (activityId: string) => {
    const matches = sheetItems.filter(item => (item.activityId ?? item.activity?.id) === activityId);
    const last = matches[matches.length - 1];
    if (!last) return;
    dispatchSheet({ type: 'open-time', itemId: last.id });
  };
  useFocusEffect(useCallback(() => {
    if (!__DEV__) return undefined;
    const stop = subscribeUiEvent(name => {
      if (name !== 'open-tomorrow') return;
      consumePreviewOpen();
      openTomorrowRef.current();
    });
    if (consumePreviewOpen()) openTomorrowRef.current();
    return stop;
  }, []));
  const saveTimeEdit = (activity: Activity, time: string) => {
    if (abortIfDateRolled()) return false;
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
    if (timeEditUnchanged(target, time, endTime)) {
      setLitId(activity.id);
      return true;
    }
    if (checkTimeConflict(sheetDate, time, endTime, target.id)) return false;
    const kept = target.activity ?? activity;
    updateScheduleItem(target.id, {
      startTime: time,
      endTime,
      activity: { ...kept, durationMinutes: duration, id: target.activityId || kept.id },
    });
    setLitId(activity.id);
    return true;
  };
  const sealTomorrow = async () => {
    if (abortIfDateRolled()) return 'date-rolled' as const;
    const ok = await seal(sheetKey, undefined, undefined, sheetItems);
    if (ok) {
      setTomorrowSealed(true);
      dispatchSheet({ type: 'close-all' });
      setPlanTargetKey(null);
      getBalance().then(setBalance).catch(() => {});
      const liveCount = liveSealItemCount(tomorrowItems);
      loadPlanSealed()
        .then(file => {
          const count = storedSealItemCount(file.dates, tomorrowKey, tomorrowLiveRef.current);
          setSealedItemCount(count == null ? liveCount : count);
        })
        .catch(() => setSealedItemCount(liveCount));
    }
    return ok;
  };
  const openHistory = () => {
    setHistoryOpen(true);
    AsyncStorage.getItem(KEYS.ALLOWANCE_LEDGER)
      .then(raw => setHistory(parseAllowanceLedger(raw).slice(-5).reverse()))
      .catch(() => setHistory([]));
  };
  const showPastBadge = !isPhone && isViewingPast;
  const showTodayButton = !isViewingToday;
  const wideAccessory = todayUsesWideAccessory({ isPhone, isLandscape });
  // Landscape tablet: two columns, and what is still to do leads the list.
  const listItems = wideAccessory && !isViewingPast ? remainingFirst(sortedItems) : sortedItems;
  const bodyColumn = wideAccessory ? todayWideColumnStyle() : contentColumnStyle(width);
  // Landscape tablet: the balance moves to the left column so the header stays short
  // and at least three upcoming items fit on an iPad mini.
  const headerBalance = showBalance && !wideAccessory;
  const headerMetrics = todayCollapsingMetrics({
    isPhone,
    isSmallPhone,
    isCompact,
    isLandscape,
    space,
    cardPad,
    cardRadius,
    titleSize,
    showPromise,
    showBalance: headerBalance,
    showDatePicker,
    showPastBadge,
    showTodayButton,
  });
  const accessoryKey = `${showPromise}:${headerBalance}:${showPastBadge}:${showDatePicker}:${isPhone}:${isSmallPhone}:${wideAccessory}`;
  const [measuredAccessory, setMeasuredAccessory] = useState<{ key: string; height: number } | null>(null);
  const measuredMatch = measuredAccessory?.key === accessoryKey ? measuredAccessory.height : null;
  // Prefer the laid-out stack when it differs from the style minimums, so the
  // resting card matches the old header instead of clipping or growing past it.
  const accessoryHeight = measuredMatch ?? headerMetrics.accessoryHeight;
  const expandedHeight = headerMetrics.expandedHeight
    + (accessoryHeight - headerMetrics.accessoryHeight);
  const collapseDistance = todayCollapseDistance(expandedHeight, headerMetrics.compactHeight);
  const collapse = useCollapsingHeader({
    distance: collapseDistance,
    fadeAt: TODAY_ACCESSORY_FADE_AT,
    snapLayout: false,
  });
  const [scrollViewport, setScrollViewport] = useState(0);
  const contentMinHeight = todayScrollContentMinHeight(scrollViewport, collapseDistance);
  const shortDate = selectedDate.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
  const longDate = selectedDate.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
  const largeTitle = todayLargeTitle(isViewingToday);
  const compactTitle = todayCompactTitle(isViewingToday, shortDate);
  const completionLabel = todayShowsCompletion(totalItems)
    ? todayCompletionLabel(dayStats.completionRate)
    : null;

  const handleAccessoryLayout = (height: number) => {
    const next = Math.ceil(height);
    if (next < 80) return;
    // A collapsed bar clips this stack. Ignore that short reading and keep
    // the resting height; a real growth (promise arriving) still applies.
    if ((collapse.faded || collapse.compactActive) && next + 1 < headerMetrics.accessoryHeight) return;
    setMeasuredAccessory((prev) => {
      if (prev && prev.key === accessoryKey && Math.abs(prev.height - next) <= 1) return prev;
      if (prev && prev.key === accessoryKey && next < prev.height - 1) return prev;
      return { key: accessoryKey, height: next };
    });
  };

  return (
    <ScreenContainer style={isLandscape && styles.containerLandscape}>
      <View style={styles.mainColumn}>
      <Animated.ScrollView
        ref={collapse.scrollRef}
        testID="today-scroll"
        style={styles.scrollView}
        contentContainerStyle={[
          todayListPadding({
            space,
            expandedHeight,
            listGap: headerMetrics.listGap,
            scrollEndPadding,
          }),
          { minHeight: contentMinHeight },
          bodyColumn,
        ]}
        contentInsetAdjustmentBehavior="never"
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.height);
          setScrollViewport((prev) => (prev === next ? prev : next));
        }}
        onScroll={collapse.onScroll}
        onScrollEndDrag={collapse.onScrollEndDrag}
        onMomentumScrollEnd={collapse.onMomentumScrollEnd}
        scrollEventThrottle={collapse.scrollEventThrottle}
        showsVerticalScrollIndicator={false}
      >

        <View style={wideAccessory ? styles.wideBody : undefined}>
        <View style={wideAccessory ? styles.wideSide : undefined}>
        {wideAccessory && showBalance ? (
          <Pressable
            testID="today-balance-line"
            onPress={openHistory}
            accessibilityRole="button"
            accessibilityLabel={balanceLabel}
            style={[styles.balanceLine, styles.wideBalance]}
          >
            <Text style={styles.balanceText}>{balanceLabel}</Text>
          </Pressable>
        ) : null}
        {tomorrowPrep === 'line' && (
          <Pressable
            testID="today-tomorrow-sealed-line"
            onPress={openTomorrow}
            accessibilityRole="button"
            accessibilityLabel={sealedStatus}
            style={[styles.tomorrowSealedLine, isPhone && { marginBottom: space }]}
          >
            <Text style={styles.tomorrowSealedLineText}>{sealedStatus}</Text>
          </Pressable>
        )}

        {tomorrowPrep === 'link' && (
          <Pressable
            testID="today-tomorrow-link"
            onPress={openTomorrow}
            accessibilityRole="button"
            accessibilityLabel={REWARD_COPY.tomorrowLink}
            style={[styles.tomorrowLink, isPhone && { marginBottom: space }]}
          >
            <MaterialIcons name="event-available" size={18} color={BrandAccent.text} />
            <Text style={styles.tomorrowLinkText}>{REWARD_COPY.tomorrowLink}</Text>
          </Pressable>
        )}

        {tomorrowPrep === 'card' && (
          <Reanimated.View entering={reduceMotion ? undefined : tomorrowCardEnter}>
            <Pressable
              testID="today-tomorrow-card"
              onPress={openTomorrow}
              accessibilityRole="button"
              accessibilityLabel={`${REWARD_COPY.tomorrowCard}, ${tomorrowHint}`}
              style={({ pressed }) => [
                styles.tomorrowCard,
                clayShadow,
                { borderRadius: cardRadius },
                isPhone && { marginBottom: space },
                pressed && styles.tomorrowCardPressed,
              ]}
            >
              <MaterialIcons name="nightlight" size={28} color={SoftPopColors.text} />
              <View style={styles.tomorrowCardCopy}>
                <Text style={styles.tomorrowCardText}>{REWARD_COPY.tomorrowCard}</Text>
                <Text style={styles.tomorrowCardHint}>{tomorrowHint}</Text>
              </View>
            </Pressable>
          </Reanimated.View>
        )}

        {scheduleItems.length > 0 && isViewingToday && (currentActivity || nextActivity) && (
          <View style={[
            styles.highlightSection,
            isCompact && styles.highlightSectionCompact,
            isPhone && { marginBottom: space, gap: space },
          ]}>
            {currentActivity && (
              <View style={[
                styles.currentActivityCard,
                isPhone && styles.currentActivityCardPhone,
                { padding: cardPad, borderRadius: cardRadius },
              ]}>
                <View style={[styles.currentActivityHeader, isPhone && styles.currentActivityHeaderPhone]}>
                  <MaterialIcons
                    name="play-circle"
                    size={isPhone ? 22 : 28}
                    color={SoftPopColors.now}
                  />
                  <Text style={[
                    styles.currentActivityTitle,
                    isPhone && styles.currentActivityTitlePhone,
                    { color: SoftPopColors.now },
                  ]}>
                    지금 할 시간!
                  </Text>
                </View>
                <View style={[styles.currentActivityContent, isPhone && styles.currentActivityContentPhone]}>
                  <View style={styles.currentActivityIconWrapper}>
                    <ActivityIcon
                      activity={currentActivity.activity}
                      size={isSmallPhone ? 40 : isCompact ? 48 : 56}
                    />
                  </View>
                  <View style={styles.currentActivityInfo}>
                    <Text
                      style={[styles.currentActivityName, isPhone && styles.currentActivityNamePhone]}
                      numberOfLines={2}
                      ellipsizeMode="tail"
                      lineBreakStrategyIOS="hangul-word"
                    >
                      {currentActivity.activity?.name}
                    </Text>
                    <Text style={[styles.currentActivityTime, isPhone && styles.currentActivityTimePhone]}>
                      {currentActivity.startTime} - {currentActivity.endTime}
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [
                    styles.completeNowButton,
                    isPhone && styles.completeNowButtonPhone,
                    pressed && styles.completeNowButtonPressed,
                  ]}
                  onPress={() => handleToggleComplete(currentActivity.id, 'button')}
                  accessibilityLabel="지금 활동 완료"
                  accessibilityRole="button"
                >
                  <MaterialIcons name="check-circle" size={22} color={SoftPopColors.white} />
                  <Text style={styles.completeNowButtonText}>완료했어요</Text>
                </Pressable>
              </View>
            )}

            {nextActivity && !currentActivity && (
              <View style={[styles.nextActivityCard, isPhone && { padding: cardPad, borderRadius: cardRadius }]}>
                <View style={styles.nextActivityHeader}>
                  <MaterialIcons
                    name="schedule"
                    size={20}
                    color={SoftPopColors.textSecondary}
                  />
                  <Text style={styles.nextActivityTitle}>다음 활동</Text>
                  <Text style={styles.nextActivityTimeUntil}>
                    {formatRemainingTime(getMinutesUntil(nextActivity.startTime, currentTime))}
                  </Text>
                </View>
                <View style={styles.nextActivityContent}>
                  <View style={styles.nextActivityIconWrapper}>
                    <ActivityIcon
                      activity={nextActivity.activity}
                      size={36}
                    />
                  </View>
                  <Text
                    style={styles.nextActivityName}
                    numberOfLines={2}
                    ellipsizeMode="tail"
                    lineBreakStrategyIOS="hangul-word"
                  >
                    {nextActivity.activity?.name}
                  </Text>
                  <Text style={styles.nextActivityTime}>
                    {nextActivity.startTime}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Progress Card with Stats */}
        {scheduleItems.length > 0 && (
          <View style={[
            styles.progressCard,
            clayShadow,
            {
              padding: isPhone ? cardPad : space,
              borderRadius: cardRadius,
              marginBottom: isPhone ? space : isCompact ? 20 : 40,
            },
            // Phones: the header / highlight section above already provide the gap.
            isPhone && { marginTop: 0 },
          ]}>
            {isSmallPhone ? (
              /* iPhone SE class: a single compact row (icon · title · bar · n/m · %). */
              <View
                style={styles.progressInlineRow}
                accessible
                accessibilityLabel={`${isViewingPast ? '달성 결과' : '진행 상황'} ${dayStats.completedItems}/${dayStats.totalItems}, ${Math.round(dayStats.completionRate)}%`}
              >
                <IconTile
                  name={uiGlyph(isViewingPast ? 'progressPast' : 'progressToday').icon}
                  size={28}
                  tileColor={uiGlyph(isViewingPast ? 'progressPast' : 'progressToday').tile}
                />
                <Text style={styles.progressInlineTitle}>
                  {isViewingPast ? '달성 결과' : '진행 상황'}
                </Text>
                <View style={styles.progressBar}>
                  <ProgressFill
                    percent={dayStats.completionRate}
                    style={[styles.progressFill, dayStats.completionRate === 100 && styles.progressFillPerfect]}
                  />
                </View>
                <Text style={styles.progressInlineCount}>
                  {dayStats.completedItems}/{dayStats.totalItems}
                </Text>
                <Text style={[
                  styles.progressInlinePercent,
                  { color: todayCompletionColor(dayStats.completionRate) },
                ]}>
                  {todayCompletionLabel(dayStats.completionRate)}
                </Text>
              </View>
            ) : (
            <>
            <View style={[styles.progressCardHeader, isPhone && styles.progressCardHeaderPhone]}>
              <IconTile
                name={uiGlyph(isViewingPast ? 'progressPast' : 'progressToday').icon}
                size={36}
                tileColor={uiGlyph(isViewingPast ? 'progressPast' : 'progressToday').tile}
              />
              <Text style={styles.progressCardTitle}>
                {isViewingPast ? '달성 결과' : '진행 상황'}
              </Text>
              <Text style={[
                styles.progressPercentage,
                { color: todayCompletionColor(dayStats.completionRate) },
              ]}>
                {todayCompletionLabel(dayStats.completionRate)}
              </Text>
            </View>

            <View style={styles.progressBarContainer}>
              <View style={styles.progressBar}>
                <ProgressFill
                  percent={dayStats.completionRate}
                  style={[styles.progressFill, dayStats.completionRate === 100 && styles.progressFillPerfect]}
                />
              </View>
              <Text style={styles.progressText}>
                {dayStats.completedItems}/{dayStats.totalItems}
              </Text>
            </View>

            {/* Stats Detail */}
            <View style={[styles.statsDetail, isPhone && styles.statsDetailPhone]}>
              <View style={styles.statItem}>
                <MaterialIcons
                  name="check-circle"
                  size={20}
                  color={SoftPopColors.success}
                />
                <Text style={styles.statText}>
                  완료 {dayStats.completedItems}개
                </Text>
              </View>
              {dayStats.missedItems > 0 && (
                <View style={styles.statItem}>
                  <MaterialIcons
                    name="cancel"
                    size={20}
                    color={SoftPopColors.error}
                  />
                  <Text style={styles.statText}>
                    놓침 {dayStats.missedItems}개
                  </Text>
                </View>
              )}
              <View style={styles.statItem}>
                <MaterialIcons
                  name="schedule"
                  size={20}
                  color={SoftPopColors.textSecondary}
                />
                <Text style={styles.statText}>
                  {dayStats.completedMinutes}/{dayStats.totalMinutes}분
                </Text>
              </View>
            </View>
            </>
            )}

            {/* Copy Button for Past Days */}
            {isViewingPast && scheduleItems.length > 0 && (
              <Pressable
                style={({ pressed }) => [
                  styles.copyButton,
                  pressed && styles.copyButtonPressed
                ]}
                onPress={handleCopyToToday}
              >
                <MaterialIcons
                  name="content-copy"
                  size={20}
                  color={SoftPopColors.primary}
                />
                <Text style={styles.copyButtonText}>
                  이 일정을 오늘로 복사
                </Text>
              </Pressable>
            )}
          </View>
        )}

        </View>
        <View style={wideAccessory ? styles.wideMain : undefined}>
        {scheduleItems.length === 0 ? (
          <View style={[
            wideAccessory ? styles.emptyStateLandscape : styles.emptyState,
            clayShadow,
            {
              borderRadius: cardRadius,
              paddingVertical: wideAccessory ? 16 : isSmallPhone ? 40 : isCompact ? 32 : 56,
              paddingHorizontal: isSmallPhone ? 24 : wideAccessory ? 24 : 0,
            },
          ]}>
            <MaterialIcons
              name="calendar-today"
              size={isSmallPhone ? 48 : 64}
              color={SoftPopColors.textSecondary}
            />
            <Text style={[styles.emptyTitle, isSmallPhone && styles.emptyTitleSmall]}>
              {isViewingToday ? '오늘 할 일이 없어요' : '아직 일정이 없어요'}
            </Text>
            <Text style={[styles.emptyMessage, isSmallPhone && styles.emptyMessageSmall]}>
              {isViewingToday ? '일정을 만들어 보세요' : '일정 만들기에서 오늘의 일과를 계획해보세요!'}
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.emptyCta,
                pressed && styles.emptyCtaPressed,
              ]}
              onPress={() => navigation.navigate('PlanSchedule')}
              accessibilityLabel="일정 만들기"
              accessibilityRole="button"
            >
              <MaterialIcons name="event-note" size={22} color={SoftPopColors.white} />
              <Text style={styles.emptyCtaText}>일정 만들기</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.scheduleItemsContainer}>
            <View style={[styles.sectionHeader, isPhone && styles.sectionHeaderPhone]}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {isViewingToday ? '오늘의 할 일' : '일정 목록'}
              </Text>
              {isViewingPast && (
                <View style={styles.readOnlyBadge}>
                  <MaterialIcons
                    name="lock"
                    size={14}
                    color={SoftPopColors.textSecondary}
                  />
                  <Text style={styles.readOnlyText}>읽기 전용</Text>
                </View>
              )}
            </View>

            {/* Landscape tablet: each row already shows its circle and bell, so the swipe hint goes. */}
            {!isViewingPast && !wideAccessory && (
              <Text style={[styles.swipeHint, isPhone && styles.swipeHintPhone]}>
                오른쪽으로 밀면 완료, 왼쪽으로 밀면 알림
              </Text>
            )}

            {listItems.map((item) => {
              const itemStatus = isViewingToday
                ? getItemStatus(item, currentTime, selectedDate)
                : isViewingFuture
                  ? getItemStatus(item, currentTime, selectedDate)
                  : item.status === 'completed'
                    ? 'completed'
                    : 'missed';

              return (
                <TodayScheduleItem
                  key={item.id}
                  scheduleItem={item}
                  itemStatus={itemStatus}
                  swipeEnabled={!isViewingPast && !isViewingFuture}
                  onToggleComplete={() => {
                    const locked = getLockedItemToast({ isViewingPast, isViewingFuture });
                    if (locked) showToast(locked);
                    else handleToggleComplete(item.id, 'button');
                  }}
                  onDisabledPress={() => {
                    showToast(
                      getLockedItemToast({ isViewingPast, isViewingFuture })
                        ?? '이미 완료한 일정이에요',
                    );
                  }}
                  onSwipeComplete={() => {
                    if (!isViewingPast && !isViewingFuture) {
                      handleToggleComplete(item.id, 'swipe');
                    }
                  }}
                  onToggleNotification={(isViewingToday || isViewingFuture) ? () => handleToggleNotification(item.id) : undefined}
                  notificationEnabled={notifications[item.id] || false}
                />
              );
            })}
          </View>
        )}
        </View>
        </View>
      </Animated.ScrollView>

      <TodayCollapsingHeader
        largeTitle={largeTitle}
        compactTitle={compactTitle}
        dateLabel={isPhone || wideAccessory ? shortDate : longDate}
        stackedDate={!isPhone && !wideAccessory}
        largeFontSize={titleSize}
        compactFontSize={todayCompactTitleSize(titleSize)}
        metrics={headerMetrics}
        expandedHeight={expandedHeight}
        accessoryHeight={accessoryHeight}
        shadow={clayShadow}
        heightProgress={collapse.heightProgress}
        motionProgress={collapse.motionProgress}
        compactActive={collapse.compactActive}
        faded={collapse.faded}
        showTodayButton={showTodayButton}
        onPressToday={handleGoToToday}
        completionLabel={completionLabel}
        completionColor={todayCompletionColor(dayStats.completionRate)}
        onAccessoryLayout={handleAccessoryLayout}
        columnMaxWidth={bodyColumn?.maxWidth}
        accessory={(
          <>
            {showPastBadge && (
              <View style={styles.pastBadge}>
                <Text style={styles.pastBadgeText}>과거</Text>
              </View>
            )}
            {wideAccessory ? (
              <WeekStrip
                selectedDate={selectedDate}
                schedules={schedules}
                onDateSelect={handleDateSelect}
                variant="full"
              />
            ) : (
              <>
                {showDatePicker && (
                  <View style={{ marginTop: TODAY_DATE_PICKER_MARGIN_TOP }}>
                    <HorizontalDatePicker
                      selectedDate={selectedDate}
                      onDateSelect={handleDateSelect}
                      schedules={schedules}
                      cardWidth={dateCardWidth}
                    />
                  </View>
                )}
                <WeekStrip
                  selectedDate={selectedDate}
                  schedules={schedules}
                  onDateSelect={handleDateSelect}
                  variant={showDatePicker ? 'summary' : 'full'}
                  dense={isSmallPhone}
                />
              </>
            )}
            {headerBalance ? (
              <Pressable
                testID="today-balance-line"
                onPress={openHistory}
                accessibilityRole="button"
                accessibilityLabel={balanceLabel}
                style={styles.balanceLine}
              >
                <Text style={styles.balanceText}>{balanceLabel}</Text>
              </Pressable>
            ) : null}
          </>
        )}
      />

      </View>

      {/* Celebration Modal (Today Only) */}
      {isViewingToday && (
        <CelebrationModal
          visible={showCelebration}
          onClose={() => {
            console.log('Celebration modal closed');
            setShowCelebration(false);
            // 완료 동작에서만 열리므로 닫은 뒤 다시 열리지 않음
          }}
        />
      )}

      <Modal
        supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
        visible={prepSheetHost(sheet).visible}
        transparent
        animationType={reduceMotion ? 'fade' : 'slide'}
        onRequestClose={() => sheetRequestCloseRef.current()}
        onDismiss={onTomorrowDismissed}
      >
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Animated.View
            style={reduceMotion ? { flex: 1 } : {
              flex: 1,
              flexDirection: 'row',
              width: width * 2,
              transform: [{
                translateX: modeSlide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -width],
                }),
              }],
            }}
          >
            <Animated.View
              style={reduceMotion ? {
                flex: 1,
                opacity: modeSlide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              } : {
                width,
                opacity: modeSlide.interpolate({
                  inputRange: [...PREP_PANEL_OPACITY.tomorrow.inputRange],
                  outputRange: [...PREP_PANEL_OPACITY.tomorrow.outputRange],
                }),
              }}
              pointerEvents={timeOpen ? 'none' : 'auto'}
            >
              <TomorrowSheet
                embedded
                visible={prepSheetHost(sheet).visible}
                focused={!timeOpen}
                highlightId={litId}
                onBindRequestClose={timeOpen ? undefined : (handler) => { sheetRequestCloseRef.current = handler; }}
                activities={devSheet === 'empty' ? [] : capActivities.length ? capActivities.slice(0, 3) : tomorrowCards}
                allActivities={devSheet === 'empty' ? [] : capActivities.length ? [...capActivities, ...pickerActivities] : pickerActivities}
                rate={allowanceRate}
                items={capActivities.length ? capActivities.map(activity => ({ id: activity.id, activityId: activity.id, activity })) : sheetItems}
                onClose={() => {
                  dispatchSheet({ type: 'dismiss' });
                  setPlanTargetKey(null);
                }}
                onPlace={placeTomorrow}
                onRemove={unplaceTomorrow}
                onEditTime={openTimeEdit}
                onSeal={sealTomorrow}
                sealed={devSheet === 'sealed-read' ? true : tomorrowSealed === true}
                catalogReady={devSheet === 'empty' || capActivities.length > 0 || cardsReady}
                onCreateActivity={() => {
                  dispatchSheet({ type: 'close-all' });
                  setPlanTargetKey(null);
                  navigation.navigate('Activities');
                }}
              />
            </Animated.View>
            <Animated.View
              style={reduceMotion ? {
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                opacity: modeSlide,
              } : {
                width,
                opacity: modeSlide.interpolate({
                  inputRange: [...PREP_PANEL_OPACITY.time.inputRange],
                  outputRange: [...PREP_PANEL_OPACITY.time.outputRange],
                }),
              }}
              pointerEvents={timeOpen ? 'auto' : 'none'}
            >
              <AddActivitySheet
                embedded
                visible={timeOpen}
                timeOnly
                onBindRequestClose={timeOpen ? (handler) => { sheetRequestCloseRef.current = handler; } : undefined}
                timeSeed={(() => {
                  const editing = sheetItems.find(item => item.id === editItemId);
                  return editing ? timeEditSeed(editing) : null;
                })()}
                activities={(() => {
                  const editing = sheetItems.find(item => item.id === editItemId);
                  const known = editing?.activity
                    ?? pickerActivities.find(activity => activity.id === (editing?.activityId ?? editing?.activity?.id));
                  return known ? [known] : [];
                })()}
                items={sheetItems.filter(item => item.id !== editItemId).map(item => ({
                  id: item.id,
                  startTime: item.startTime,
                  endTime: item.endTime,
                  name: item.activity?.name,
                }))}
                onClose={() => dispatchSheet({ type: 'close-time' })}
                onSave={(activity, time) => saveTimeEdit(activity, time)}
                onManageActivities={() => {
                  dispatchSheet({ type: 'close-all' });
                  setPlanTargetKey(null);
                  navigation.navigate('Activities');
                }}
              />
            </Animated.View>
          </Animated.View>
        </View>
      </Modal>
      <AllowanceHistorySheet
        visible={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
      />

      <Toast
        message={toastMessage}
        visible={toastVisible}
        duration={toastDuration}
        testID={toastMessage === PLAN_DATE_CHANGED_TOAST ? 'plan-date-toast' : undefined}
        actionLabel={toastActionLabel}
        onAction={toastActionRef.current}
        bottomOffset={tabBarOffset + 12}
        onHide={() => {
          setToastVisible(false);
          setToastActionLabel(undefined);
          toastActionRef.current = undefined;
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SoftPopColors.background, // Cream
  },
  mainColumn: {
    flex: 1,
  },
  wideBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 24,
  },
  wideBalance: {
    marginTop: 0,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  wideSide: {
    width: '40%',
    maxWidth: 440,
  },
  wideMain: {
    flex: 1,
    minWidth: 0,
  },
  scrollView: {
    flex: 1,
  },
  pastBadge: {
    marginTop: 12,
    alignSelf: 'flex-start',
    backgroundColor: SoftPopColors.textSecondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  pastBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: SoftPopColors.white,
    fontFamily: 'BMJUA',
  },
  progressCard: {
    backgroundColor: SoftPopColors.white,
    borderRadius: 24,
    padding: 32,
    marginTop: 20,
    marginBottom: 40,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
  },
  progressCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  progressCardHeaderPhone: {
    marginBottom: 10,
    gap: 8,
  },
  statsDetailPhone: {
    gap: 14,
    marginTop: 12,
    paddingTop: 12,
  },
  progressInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 28,
  },
  progressInlineTitle: {
    fontSize: 16,
    color: SoftPopColors.text,
    fontFamily: 'BMJUA',
  },
  progressInlineCount: {
    fontSize: 15,
    color: SoftPopColors.text,
    fontFamily: 'BMJUA',
  },
  progressInlinePercent: {
    fontSize: 17,
    color: BrandAccent.text,
    fontFamily: 'BMJUA',
    minWidth: 40,
    textAlign: 'right',
  },
  progressCardTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: SoftPopColors.text,
    flex: 1,
    fontFamily: 'BMJUA',
  },
  progressPercentage: {
    fontSize: 24,
    fontWeight: '700',
    color: BrandAccent.text,
    fontFamily: 'BMJUA',
  },
  progressFillPerfect: {
    backgroundColor: SoftPopColors.complete,
  },
  statsDetail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 2,
    borderTopColor: SoftPopColors.background,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statText: {
    fontSize: 14,
    fontWeight: '500',
    color: SoftPopColors.textSecondary,
    fontFamily: 'BMJUA',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 20,
    paddingVertical: 16,
    borderRadius: 24, // rounded-3xl
    backgroundColor: '#FFF0F0',
    borderWidth: 2,
    borderColor: SoftPopColors.primary,
    // 3D pressable effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  copyButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  copyButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: SoftPopColors.primary,
    fontFamily: 'BMJUA',
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  progressBar: {
    flex: 1,
    height: 12,
    backgroundColor: SoftPopColors.background,
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: SoftPopColors.today,
    borderRadius: 6,
  },
  progressText: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    minWidth: 48,
    textAlign: 'right',
    fontFamily: 'BMJUA',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 56,
    backgroundColor: SoftPopColors.white,
    borderRadius: 24, // rounded-3xl
    borderWidth: 3,
    borderColor: SoftPopColors.textSecondary,
    borderStyle: 'dashed',
    // Soft floating effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  emptyStateLandscape: {
    alignSelf: 'stretch',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: SoftPopColors.white,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: SoftPopColors.textSecondary,
    borderStyle: 'dashed',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  containerLandscape: {
    flexDirection: 'row',
  },
  wideAccessoryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  wideAccessoryPicker: {
    flex: 1.4,
    minWidth: 0,
  },
  wideAccessoryWeek: {
    flex: 1,
    minWidth: 0,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: SoftPopColors.text,
    marginBottom: 12,
    fontFamily: 'BMJUA',
  },
  emptyTitleSmall: {
    fontSize: 20,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 16,
    fontWeight: '500',
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 24,
    fontFamily: 'BMJUA',
  },
  emptyMessageSmall: {
    fontSize: 15,
    lineHeight: 22,
    paddingHorizontal: 0,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
    backgroundColor: SoftPopColors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },
  emptyCtaPressed: {
    transform: [{ translateY: 2 }],
    shadowOpacity: 0.12,
  },
  emptyCtaText: {
    fontSize: 18,
    color: SoftPopColors.white,
    fontFamily: 'BMJUA',
  },
  completeNowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    backgroundColor: SoftPopColors.complete,
    paddingVertical: 14,
    borderRadius: 20,
  },
  completeNowButtonPhone: {
    marginTop: 10,
    paddingVertical: 12,
    minHeight: 48,
    borderRadius: 18,
  },
  completeNowButtonPressed: {
    transform: [{ translateY: 2 }],
    opacity: 0.9,
  },
  completeNowButtonText: {
    fontSize: 18,
    color: SoftPopColors.white,
    fontFamily: 'BMJUA',
  },
  highlightSection: {
    marginBottom: 32,
    gap: 20,
  },
  highlightSectionCompact: {
    marginBottom: 20,
  },
  currentActivityCard: {
    backgroundColor: SoftPopColors.nowSurface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 4,
    borderColor: SoftPopColors.now,
    shadowColor: SoftPopColors.now,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 8,
  },
  currentActivityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  currentActivityCardPhone: {
    borderWidth: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  currentActivityHeaderPhone: {
    gap: 6,
    marginBottom: 8,
  },
  currentActivityTitlePhone: {
    fontSize: 16,
    lineHeight: 22,
  },
  currentActivityContentPhone: {
    gap: 12,
  },
  currentActivityNamePhone: {
    fontSize: 18,
    lineHeight: 24,
    marginBottom: 2,
  },
  currentActivityTimePhone: {
    fontSize: 15,
    lineHeight: 20,
  },
  currentActivityTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: SoftPopColors.now,
    fontFamily: 'BMJUA',
  },
  currentActivityContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  currentActivityIconWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  currentActivityInfo: {
    flex: 1,
  },
  currentActivityName: {
    fontSize: 22,
    fontWeight: '600',
    color: SoftPopColors.text,
    marginBottom: 8,
    lineHeight: 28,
    fontFamily: 'BMJUA',
  },
  currentActivityTime: {
    fontSize: 18,
    fontWeight: '500',
    color: SoftPopColors.textSecondary,
    lineHeight: 24,
    fontFamily: 'BMJUA',
  },
  nextActivityCard: {
    backgroundColor: SoftPopColors.white,
    borderRadius: 24, // rounded-3xl
    padding: 20,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    // Soft floating effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  nextActivityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  nextActivityTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: SoftPopColors.textSecondary,
    textTransform: 'uppercase',
    flex: 1,
    letterSpacing: 0.5,
    fontFamily: 'BMJUA',
  },
  nextActivityTimeUntil: {
    fontSize: 14,
    fontWeight: '700',
    color: SoftPopColors.now,
    fontFamily: 'BMJUA',
  },
  nextActivityContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nextActivityIconWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextActivityName: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    flex: 1,
    lineHeight: 24,
    fontFamily: 'BMJUA',
  },
  nextActivityTime: {
    fontSize: 16,
    fontWeight: '500',
    color: SoftPopColors.textSecondary,
    lineHeight: 22,
    fontFamily: 'BMJUA',
  },
  scheduleItemsContainer: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: SoftPopColors.text,
    fontFamily: 'BMJUA',
  },
  sectionHeaderPhone: {
    marginBottom: 0,
  },
  swipeHintPhone: {
    marginBottom: 0,
    marginTop: -4,
  },
  swipeHint: {
    fontSize: 13,
    color: SoftPopColors.textSecondary,
    fontFamily: 'BMJUA',
    marginBottom: 8,
  },
  readOnlyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: SoftPopColors.background,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  readOnlyText: {
    fontSize: 12,
    fontWeight: '600',
    color: SoftPopColors.textSecondary,
    fontFamily: 'BMJUA',
  },
  tomorrowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: SoftPopColors.primary,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: SoftPopColors.primary,
    paddingHorizontal: 20,
    paddingVertical: 16,
    minHeight: 64,
    marginBottom: 16,
  },
  tomorrowCardPressed: {
    opacity: 0.9,
  },
  tomorrowCardCopy: {
    flex: 1,
    minWidth: 0,
  },
  tomorrowCardText: {
    fontFamily: 'BMJUA',
    fontSize: 20,
    lineHeight: 28,
    color: SoftPopColors.text,
  },
  tomorrowCardHint: {
    fontFamily: 'BMJUA',
    fontSize: 15,
    lineHeight: 22,
    color: SoftPopColors.text,
  },
  balanceLine: {
    marginTop: BALANCE_LINE_MARGIN,
    minHeight: BALANCE_LINE_HEIGHT,
    justifyContent: 'center',
  },
  balanceText: {
    fontFamily: 'BMJUA',
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.text,
  },
  tomorrowSealedLine: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  // A real button (same look as 계획's 내일 준비), not quiet underlined text.
  tomorrowLink: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 12,
    paddingHorizontal: 16,
    borderRadius: MIN_TOUCH_TARGET / 2,
    backgroundColor: BrandAccent.soft,
  },
  tomorrowLinkText: {
    fontFamily: 'BMJUA',
    fontSize: 15,
    lineHeight: 22,
    color: BrandAccent.text,
  },
  tomorrowSealedLineText: {
    fontFamily: 'BMJUA',
    fontSize: 15,
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
  },
});

