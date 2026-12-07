/**
 * Three big cards for tomorrow. Tap one to place it after the previous item.
 * Tap it again to take it back. "다른 활동" opens the full list in this same
 * sheet (tap only, no typing). "내일 준비 끝" seals the day.
 * Time editing is an inner mode of this same Modal (no second sheet).
 * The suggestion view sits on one iPhone SE screen (375 x 667) without a scroll.
 * On the list, only the activity list scrolls.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSyncExternalStore } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import type { Activity } from '../types';
import ActivityIcon from './ActivityIcon';
import ModalBackdrop, { sheetFrameStyle } from './ModalBackdrop';
import { modalStyles } from '../constants/modalStyle';
import { BrandAccent, SealButtonColors, SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  REWARD_COPY,
  canFinishTomorrow,
  formatRateBadge,
  placedChipLabel,
  placedProgressCopy,
  sealedReadSummary,
  showCountingCapHelper,
  showSealControl,
  tomorrowSheetBody,
} from '../utils/tomorrowPlan';
import {
  distinctActivityIds,
  SHEET_CAP_HINT,
  SHEET_ITEM_CAP,
  SHEET_OTHER_ACTIVITY,
  sheetPlaceAction,
} from '../utils/planAhead';
import {
  clampDuration,
  DAY_END_MIN,
  formatRange,
  fromMinutes,
  MAX_DURATION,
  MIN_DURATION,
  SpanItem,
  TIME_STEP_MIN,
  validateSlot,
} from '../utils/planList';
import { sealFailureSuppressedByDateChange } from '../utils/planDateToast';
import {
  clearPreviewTimeMode,
  consumePreviewTimeMode,
  getUiPreview,
  previewCapActivities,
  subscribeUiEvent,
  subscribeUiPreview,
} from '../utils/uiPreview';

/**
 * Link blue for this sheet only. SoftPopColors.link (#2196F3) is 3.12:1 on
 * the white sheet. #1565C0 is 5.75:1 on white and 5.49:1 on #FFF9F0.
 */
const SHEET_LINK = '#1565C0';

type PlacedItem = {
  id?: string;
  activityId?: string;
  activity?: { id: string; name?: string; emojiKey?: string };
};

export type TimeEditStart = {
  seed: { startMin: number; durationMin: number };
  spans: SpanItem[];
};

type Props = {
  visible: boolean;
  /** Up to three suggestion cards, most-used first. */
  activities: Activity[];
  /** Full visible set, already in orderByUsage order. */
  allActivities: Activity[];
  rate: number;
  items: PlacedItem[];
  onClose: () => void;
  onPlace: (activity: Activity) => boolean;
  onRemove: (activity: Activity) => void;
  /** Long-press. Returns the current slot, or null when the row is gone. */
  onEditTime: (activityId: string) => TimeEditStart | null;
  onSaveTime: (activity: Activity, startTime: string) => boolean;
  onExitTime?: () => void;
  /** After the close animation. The date-change toast waits for this. */
  onDismissed?: () => void;
  onSeal: () => Promise<boolean>;
  onCreateActivity: () => void;
  catalogReady: boolean;
  /** Target date is already sealed. The sheet opens read-only until 다시 고치기. */
  sealed?: boolean;
};

const SHORT_SCREEN = 700;
const STEP_HOUR = 60;

function isPlaced(items: PlacedItem[], activityId: string): boolean {
  return items.some(item => (item.activityId ?? item.activity?.id) === activityId);
}

function focusTitle(ref: React.RefObject<View | null>, title: string) {
  const node = findNodeHandle(ref.current);
  if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
  AccessibilityInfo.announceForAccessibility(title);
}

export default function TomorrowSheet({
  visible,
  activities,
  allActivities,
  rate,
  items,
  onClose,
  onPlace,
  onRemove,
  onEditTime,
  onSaveTime,
  onExitTime,
  onDismissed,
  onSeal,
  onCreateActivity,
  catalogReady,
  sealed = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height, width: windowWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const preview = useSyncExternalStore(subscribeUiPreview, getUiPreview, getUiPreview);
  const devSheet = __DEV__ ? preview.sheet : 'live';
  const capPreview = devSheet === 'over-cap' || devSheet === 'sealed-read';
  const previewActivities = capPreview ? previewCapActivities() : [];
  const viewActivities = devSheet === 'empty' ? [] : activities;
  const viewAll = devSheet === 'empty' ? [] : capPreview ? [...previewActivities, ...allActivities] : allActivities;
  const viewItems: PlacedItem[] = capPreview
    ? previewActivities.map(activity => ({ id: activity.id, activityId: activity.id, activity }))
    : items;
  const viewSealed = devSheet === 'sealed-read' ? true : sealed;
  const viewReady = devSheet === 'empty' || capPreview || catalogReady;

  const [note, setNote] = useState('');
  const [sealing, setSealing] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [reedit, setReedit] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [timeActivity, setTimeActivity] = useState<Activity | null>(null);
  const [timeStart, setTimeStart] = useState(7 * 60);
  const [timeDuration, setTimeDuration] = useState(30);
  const [timeSpans, setTimeSpans] = useState<SpanItem[]>([]);
  const [litId, setLitId] = useState<string | null>(null);
  const [lockedHeight, setLockedHeight] = useState<number | null>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const sealingRef = useRef(false);
  const animating = useRef(false);
  const showTimeRef = useRef(false);
  const listModeRef = useRef(false);
  const homeHeightRef = useRef(0);
  const titleRef = useRef<View>(null);
  const slide = useRef(new Animated.Value(0)).current;
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedDismiss = useRef(false);
  const onDismissedRef = useRef(onDismissed);
  const onExitTimeRef = useRef(onExitTime);
  const onCloseRef = useRef(onClose);
  onDismissedRef.current = onDismissed;
  onExitTimeRef.current = onExitTime;
  onCloseRef.current = onClose;
  showTimeRef.current = showTime;
  listModeRef.current = listMode;

  const compact = height <= SHORT_SCREEN;
  const distinctIds = distinctActivityIds(viewItems);
  const sealedSummary = viewSealed && !reedit;
  const body = tomorrowSheetBody({
    catalogCount: viewAll.length,
    catalogReady: viewReady,
    sealed: viewSealed,
    reedit,
  });
  const allowSeal = showSealControl(viewSealed);
  const canSeal = allowSeal && canFinishTomorrow(distinctIds.length) && !sealing;
  const atCap = distinctIds.length >= SHEET_ITEM_CAP;
  const catalog = new Map<string, Activity>();
  for (const activity of [...viewAll, ...viewActivities, ...previewActivities]) {
    if (!catalog.has(activity.id)) catalog.set(activity.id, activity);
  }
  const placedChips = distinctIds.flatMap(id => {
    const known = catalog.get(id);
    const fromItem = viewItems.find(item => (item.activityId ?? item.activity?.id) === id)?.activity;
    const activity = known ?? (fromItem?.name ? {
      id,
      name: fromItem.name,
      emojiKey: fromItem.emojiKey ?? 'pin',
      colorKey: 'yellow' as const,
      durationMinutes: 30,
      category: 'play' as const,
      isDefault: false,
      createdAt: '',
      updatedAt: '',
    } satisfies Activity : null);
    return activity ? [activity] : [];
  });
  const sheetMax = Math.max(320, height - insets.top - 8);
  const outsideList = (compact ? 120 : 136) + (atCap ? 28 : 0);
  const listMaxHeight = Math.max(96, sheetMax - outsideList);
  const width = pageWidth || Math.min(windowWidth, 560) - 40;
  const title = showTime
    ? REWARD_COPY.pickTime
    : sealedSummary
      ? sealedReadSummary(distinctIds.length)
      : listMode
        ? SHEET_OTHER_ACTIVITY
        : REWARD_COPY.tomorrowCard;

  useEffect(() => {
    if (!visible) {
      setListMode(false);
      setReedit(false);
      setNote('');
      setShowTime(false);
      setTimeActivity(null);
      setLockedHeight(null);
      slide.setValue(0);
      animating.current = false;
    }
  }, [visible, slide]);

  useEffect(() => {
    if (visible) {
      firedDismiss.current = false;
      return;
    }
    const ms = reduceMotion ? 320 : 480;
    dismissTimer.current = setTimeout(() => {
      if (firedDismiss.current) return;
      firedDismiss.current = true;
      onDismissedRef.current?.();
    }, ms);
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, [visible, reduceMotion]);

  useEffect(() => () => {
    if (litTimer.current) clearTimeout(litTimer.current);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => focusTitle(titleRef, title));
    return () => cancelAnimationFrame(frame);
  }, [visible, title]);

  const placedRef = useRef(placedChips);
  placedRef.current = placedChips;
  useEffect(() => {
    if (!__DEV__ || !visible) return;
    const enterPreviewTime = () => {
      if (animating.current) return;
      clearPreviewTimeMode();
      const activity = placedRef.current[0] ?? previewCapActivities()[0];
      if (!activity) return;
      setTimeActivity(activity);
      setTimeStart(7 * 60);
      setTimeDuration(30);
      setTimeSpans([]);
      setLockedHeight(homeHeightRef.current || null);
      setShowTime(true);
      slide.setValue(reduceMotion ? 1 : 0);
      if (reduceMotion) return;
      animating.current = true;
      Animated.timing(slide, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => { animating.current = false; });
    };
    const pending = consumePreviewTimeMode();
    const stop = subscribeUiEvent(name => {
      if (name === 'open-time') enterPreviewTime();
    });
    if (pending) enterPreviewTime();
    return stop;
  }, [visible, reduceMotion, slide]);

  const place = (activity: Activity) => {
    const action = sheetPlaceAction(viewItems, activity.id);
    if (action === 'blocked') return;
    if (action === 'remove') {
      setNote('');
      onRemove(activity);
      return;
    }
    const ok = onPlace(activity);
    setNote(ok ? '' : REWARD_COPY.dayFull);
    if (ok) setListMode(false);
  };

  const finish = () => {
    if (!canFinishTomorrow(distinctIds.length) || sealingRef.current) return;
    sealingRef.current = true;
    setSealing(true);
    setNote('');
    onSeal()
      .then(ok => {
        if (!ok && !sealFailureSuppressedByDateChange()) setNote(REWARD_COPY.sealFailed);
      })
      .catch(() => {
        if (!sealFailureSuppressedByDateChange()) setNote(REWARD_COPY.sealFailed);
      })
      .finally(() => {
        sealingRef.current = false;
        setSealing(false);
      });
  };

  const leaveTime = () => {
    if (!showTimeRef.current || animating.current) return;
    animating.current = true;
    const done = () => {
      animating.current = false;
      setShowTime(false);
      setTimeActivity(null);
      setLockedHeight(null);
      onExitTimeRef.current?.();
    };
    if (reduceMotion) {
      Animated.timing(slide, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(() => done());
      return;
    }
    Animated.timing(slide, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => done());
  };

  const beginTime = (activity: Activity) => {
    if (animating.current || sealingRef.current) return;
    const started = onEditTime(activity.id);
    if (!started) return;
    setTimeActivity(activity);
    setTimeStart(started.seed.startMin);
    setTimeDuration(started.seed.durationMin);
    setTimeSpans(started.spans);
    setLockedHeight(homeHeightRef.current || null);
    setShowTime(true);
    animating.current = true;
    Animated.timing(slide, {
      toValue: 1,
      duration: reduceMotion ? 180 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => { animating.current = false; });
  };

  const saveTime = () => {
    if (!timeActivity) return;
    const ok = onSaveTime({ ...timeActivity, durationMinutes: timeDuration }, fromMinutes(timeStart));
    if (!ok) return;
    const id = timeActivity.id;
    setLitId(id);
    if (litTimer.current) clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => {
      setLitId(current => (current === id ? null : current));
    }, 1200);
    leaveTime();
  };

  const requestClose = () => {
    if (sealingRef.current || animating.current) return;
    if (showTimeRef.current) {
      leaveTime();
      return;
    }
    onCloseRef.current();
  };
  const onModalClose = () => {
    if (sealingRef.current || animating.current) return;
    if (showTimeRef.current) {
      leaveTime();
      return;
    }
    if (listModeRef.current) {
      setListMode(false);
      setNote('');
      return;
    }
    onCloseRef.current();
  };
  const fireDismissed = () => {
    if (firedDismiss.current) return;
    firedDismiss.current = true;
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    onDismissedRef.current?.();
  };

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => (
      !animating.current
      && gesture.dy > 18
      && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2
    ),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < 48 || animating.current) return;
      if (showTimeRef.current) {
        leaveTime();
        return;
      }
      if (listModeRef.current) {
        setListMode(false);
        return;
      }
      onCloseRef.current();
    },
  })).current;

  const capLine = atCap ? (
    <Text testID="tomorrow-cap-hint" style={styles.hint}>{SHEET_CAP_HINT}</Text>
  ) : null;
  const capHelper = showCountingCapHelper(distinctIds.length) ? (
    <Text testID="tomorrow-allowance-cap" style={styles.capHelper}>{REWARD_COPY.countingCap}</Text>
  ) : null;

  const chips = placedChips.length > 0 ? (
    <View style={styles.chipRow}>
      {placedChips.map(activity => {
        const lit = litId === activity.id;
        if (sealedSummary) {
          return (
            <View
              key={activity.id}
              testID={`tomorrow-placed-${activity.id}`}
              accessibilityLabel={activity.name}
              style={styles.chip}
            >
              <ActivityIcon activity={activity} size={28} />
              <Text style={styles.chipName} numberOfLines={1}>{activity.name}</Text>
            </View>
          );
        }
        return (
          <Pressable
            key={activity.id}
            testID={`tomorrow-placed-${activity.id}`}
            onPress={() => place(activity)}
            onLongPress={() => beginTime(activity)}
            accessibilityRole="button"
            accessibilityLabel={placedChipLabel(activity.name)}
            accessibilityState={{ selected: lit }}
            style={({ pressed }) => [
              styles.chip,
              lit && styles.chipLit,
              pressed && !reduceMotion && styles.cardPressed,
            ]}
          >
            <ActivityIcon activity={activity} size={28} />
            <Text style={styles.chipName} numberOfLines={1}>{activity.name}</Text>
            <Text style={styles.chipRemove}>×</Text>
          </Pressable>
        );
      })}
    </View>
  ) : null;

  const home = listMode ? (
    <>
      {capLine}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      <ScrollView
        testID="tomorrow-activity-list"
        style={[styles.list, { maxHeight: listMaxHeight }]}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        bounces={false}
      >
        {viewAll.map(activity => {
          const placed = isPlaced(viewItems, activity.id);
          const blocked = sheetPlaceAction(viewItems, activity.id) === 'blocked';
          return (
            <Pressable
              key={activity.id}
              testID={`tomorrow-activity-${activity.id}`}
              onPress={() => place(activity)}
              onLongPress={placed ? () => beginTime(activity) : undefined}
              disabled={blocked}
              accessibilityRole="button"
              accessibilityState={{ disabled: blocked, selected: placed }}
              accessibilityLabel={placed ? `${activity.name}, 넣음` : activity.name}
              style={({ pressed }) => [
                styles.listCard,
                pressed && !blocked && !reduceMotion && styles.cardPressed,
              ]}
            >
              <ActivityIcon activity={activity} size={32} />
              <Text style={[styles.listName, blocked && styles.cardNameOff]} numberOfLines={1}>{activity.name}</Text>
              {placed ? <MaterialIcons name="check" size={22} color={SoftPopColors.complete} /> : null}
            </Pressable>
          );
        })}
        <Pressable
          testID="tomorrow-create-activity"
          onPress={onCreateActivity}
          style={styles.link}
          accessibilityRole="button"
          accessibilityLabel={REWARD_COPY.createActivity}
        >
          <Text style={styles.linkText}>{REWARD_COPY.createActivity}</Text>
        </Pressable>
      </ScrollView>
    </>
  ) : (
    <>
      {chips}
      <View style={styles.cards}>
        {viewActivities.slice(0, 3).map((activity, index) => {
          const placed = isPlaced(viewItems, activity.id);
          const blocked = sheetPlaceAction(viewItems, activity.id) === 'blocked';
          return (
            <Pressable
              key={activity.id}
              testID={`tomorrow-card-${index}`}
              onPress={() => place(activity)}
              onLongPress={placed ? () => beginTime(activity) : undefined}
              disabled={blocked}
              accessibilityRole="button"
              accessibilityState={{ disabled: blocked, selected: placed }}
              accessibilityLabel={placed
                ? `${activity.name}, 넣음, ${formatRateBadge(rate)}`
                : `${activity.name}, ${formatRateBadge(rate)}`}
              style={({ pressed }) => [
                styles.card,
                { minHeight: compact ? 72 : 96 },
                pressed && !blocked && !reduceMotion && styles.cardPressed,
              ]}
            >
              <ActivityIcon activity={activity} size={compact ? 40 : 48} />
              <View style={styles.cardText}>
                <Text style={[styles.cardName, blocked && styles.cardNameOff]} numberOfLines={1}>{activity.name}</Text>
              </View>
              {placed ? <MaterialIcons name="check" size={22} color={SoftPopColors.complete} /> : null}
              <Text style={styles.rate}>{formatRateBadge(rate)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        testID="tomorrow-other-activity"
        onPress={() => { setNote(''); setListMode(true); }}
        accessibilityRole="button"
        accessibilityLabel={SHEET_OTHER_ACTIVITY}
        style={({ pressed }) => [styles.other, pressed && !reduceMotion && styles.cardPressed]}
      >
        <Text style={styles.otherText}>{SHEET_OTHER_ACTIVITY}</Text>
      </Pressable>
      <Text testID="tomorrow-progress" style={styles.hint}>{placedProgressCopy(distinctIds.length)}</Text>
      {capLine}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {capHelper}
      {allowSeal ? (
        <Pressable
          testID="tomorrow-seal"
          onPress={finish}
          disabled={!canSeal}
          accessibilityRole="button"
          accessibilityLabel={REWARD_COPY.seal}
          accessibilityState={{ disabled: !canSeal }}
          style={({ pressed }) => [
            styles.seal,
            !canSeal && styles.sealDisabled,
            pressed && canSeal && !reduceMotion && styles.cardPressed,
          ]}
        >
          <Text style={[styles.sealText, !canSeal && styles.sealTextDisabled]}>{REWARD_COPY.seal}</Text>
        </Pressable>
      ) : (
        <Pressable
          testID="tomorrow-close"
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel={REWARD_COPY.close}
          style={({ pressed }) => [
            styles.seal,
            styles.closeButton,
            pressed && !reduceMotion && styles.cardPressed,
          ]}
        >
          <Text style={styles.sealText}>{REWARD_COPY.close}</Text>
        </Pressable>
      )}
    </>
  );

  const slot = validateSlot(timeSpans, timeStart, timeDuration);
  const moveStart = (delta: number) => setTimeStart(value => Math.max(0, Math.min(DAY_END_MIN - TIME_STEP_MIN, value + delta)));
  const Step = ({ icon, label, onPress, disabled }: { icon: 'remove' | 'add'; label: string; onPress: () => void; disabled?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.step, disabled && styles.stepDisabled, pressed && !disabled && !reduceMotion && styles.cardPressed]}
    >
      <MaterialIcons name={icon} size={22} color={disabled ? SoftPopColors.textSecondary : SoftPopColors.text} />
    </Pressable>
  );

  const timePane = (
    <View testID="tomorrow-time-mode">
      <Text style={styles.timeName} numberOfLines={1}>{timeActivity?.name ?? '활동'}</Text>
      <View style={styles.timeRow}>
        <View style={styles.timeCol}>
          <Text style={styles.timeLabel}>시작 시간</Text>
          <View style={styles.stepper}>
            <Step icon="remove" label="10분 앞으로" onPress={() => moveStart(-TIME_STEP_MIN)} disabled={timeStart <= 0} />
            <Text style={styles.timeValue}>{fromMinutes(timeStart)}</Text>
            <Step icon="add" label="10분 뒤로" onPress={() => moveStart(TIME_STEP_MIN)} />
          </View>
          <View style={styles.hourRow}>
            <Pressable style={styles.hourBtn} onPress={() => moveStart(-STEP_HOUR)} accessibilityRole="button" accessibilityLabel="1시간 앞">
              <Text style={styles.hourText}>1시간 앞</Text>
            </Pressable>
            <Pressable style={styles.hourBtn} onPress={() => moveStart(STEP_HOUR)} accessibilityRole="button" accessibilityLabel="1시간 뒤">
              <Text style={styles.hourText}>1시간 뒤</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.timeCol}>
          <Text style={styles.timeLabel}>걸리는 시간</Text>
          <View style={styles.stepper}>
            <Step icon="remove" label="10분 줄이기" onPress={() => setTimeDuration(value => clampDuration(value - TIME_STEP_MIN))} disabled={timeDuration <= MIN_DURATION} />
            <Text style={styles.timeValue}>{timeDuration}분</Text>
            <Step icon="add" label="10분 늘리기" onPress={() => setTimeDuration(value => clampDuration(value + TIME_STEP_MIN))} disabled={timeDuration >= MAX_DURATION} />
          </View>
        </View>
      </View>
      {slot.ok ? (
        <Text style={styles.timeOk}>{formatRange(fromMinutes(timeStart), slot.endTime)}에 넣어요</Text>
      ) : (
        <Text style={styles.note}>{slot.message}</Text>
      )}
      <Pressable
        testID="tomorrow-time-save"
        onPress={saveTime}
        disabled={!slot.ok || !timeActivity}
        accessibilityRole="button"
        accessibilityLabel="시간 저장"
        accessibilityState={{ disabled: !slot.ok || !timeActivity }}
        style={({ pressed }) => [
          styles.seal,
          (!slot.ok || !timeActivity) && styles.sealDisabled,
          pressed && slot.ok && !reduceMotion && styles.cardPressed,
        ]}
      >
        <Text style={[styles.sealText, (!slot.ok || !timeActivity) && styles.sealTextDisabled]}>시간 저장</Text>
      </Pressable>
    </View>
  );

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -width],
  });
  const homeOpacity = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const timeOpacity = slide;

  const editBody = reduceMotion ? (
    <View style={lockedHeight ? { minHeight: lockedHeight } : undefined}>
      <Animated.View style={{ opacity: homeOpacity }} pointerEvents={showTime ? 'none' : 'auto'}>
        <View
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            if (!showTime && next > 0) homeHeightRef.current = next;
          }}
        >
          {home}
        </View>
      </Animated.View>
      <Animated.View
        pointerEvents={showTime ? 'auto' : 'none'}
        style={[styles.timeOverlay, { opacity: timeOpacity }]}
      >
        {timePane}
      </Animated.View>
    </View>
  ) : (
    <View
      style={[styles.viewport, showTime && lockedHeight ? { height: lockedHeight } : null]}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0 && next !== pageWidth) setPageWidth(next);
      }}
    >
      <Animated.View style={[styles.pager, { width: width * 2, transform: [{ translateX }] }]}>
        <View
          style={{ width }}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            if (!showTime && next > 0) homeHeightRef.current = next;
          }}
        >
          {home}
        </View>
        <View style={{ width }}>{timePane}</View>
      </Animated.View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onModalClose}
      onDismiss={fireDismissed}
    >
      <View style={modalStyles.sheetOverlay}>
        <ModalBackdrop onPress={requestClose} />
        <View
          testID="tomorrow-sheet"
          style={[sheetFrameStyle(insets.bottom), styles.sheet, { maxHeight: sheetMax }]}
        >
          <View style={styles.headerRow} {...pan.panHandlers} testID="tomorrow-sheet-header">
            {showTime ? (
              <Pressable
                testID="tomorrow-time-back"
                onPress={leaveTime}
                disabled={sealing}
                accessibilityRole="button"
                accessibilityLabel="뒤로"
                style={({ pressed }) => [styles.back, pressed && !reduceMotion && styles.cardPressed]}
              >
                <MaterialIcons name="chevron-left" size={28} color={SoftPopColors.text} />
              </Pressable>
            ) : listMode ? (
              <Pressable
                testID="tomorrow-activity-back"
                onPress={() => { setListMode(false); setNote(''); }}
                disabled={sealing}
                accessibilityRole="button"
                accessibilityLabel="뒤로"
                style={({ pressed }) => [styles.back, pressed && !reduceMotion && styles.cardPressed]}
              >
                <MaterialIcons name="arrow-back" size={24} color={SoftPopColors.text} />
              </Pressable>
            ) : null}
            <View
              ref={titleRef}
              collapsable={false}
              accessible
              accessibilityRole="header"
              accessibilityLabel={title}
              style={styles.titleWrap}
            >
              <Text
                testID={showTime ? 'tomorrow-time-title' : sealedSummary ? 'tomorrow-sealed-summary' : 'tomorrow-sheet-title'}
                style={[modalStyles.title, styles.title]}
                numberOfLines={1}
                importantForAccessibility="no"
              >
                {title}
              </Text>
            </View>
            {showTime ? null : (
              <Pressable
                testID="tomorrow-sheet-close"
                onPress={requestClose}
                disabled={sealing}
                style={({ pressed }) => [modalStyles.closeButton, pressed && !reduceMotion && modalStyles.closeButtonPressed]}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.close}
              >
                <MaterialIcons name="close" size={24} color={SoftPopColors.text} />
              </Pressable>
            )}
          </View>

          {body === 'empty' && !showTime ? (
            <View testID="tomorrow-empty">
              <Text testID="tomorrow-empty-message" style={styles.emptyMessage}>{REWARD_COPY.emptyActivities}</Text>
              <Pressable
                testID="tomorrow-empty-create"
                onPress={onCreateActivity}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.createActivity}
                style={({ pressed }) => [styles.seal, pressed && !reduceMotion && styles.cardPressed]}
              >
                <Text style={styles.sealText}>{REWARD_COPY.createActivity}</Text>
              </Pressable>
            </View>
          ) : body === 'read' && !showTime ? (
            <>
              {chips}
              {capHelper}
              <Pressable
                testID="tomorrow-close"
                onPress={requestClose}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.close}
                style={({ pressed }) => [
                  styles.seal,
                  styles.closeButton,
                  pressed && !reduceMotion && styles.cardPressed,
                ]}
              >
                <Text style={styles.sealText}>{REWARD_COPY.close}</Text>
              </Pressable>
              <Pressable
                testID="tomorrow-reedit"
                onPress={() => setReedit(true)}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.reedit}
                style={styles.link}
              >
                <Text style={styles.linkText}>{REWARD_COPY.reedit}</Text>
              </Pressable>
            </>
          ) : editBody}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MIN_TOUCH_TARGET,
    gap: 8,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    flex: 1,
  },
  back: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewport: {
    overflow: 'hidden',
  },
  pager: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  cards: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: SoftPopColors.background,
    minHeight: MIN_TOUCH_TARGET,
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardText: {
    flex: 1,
    minWidth: 0,
  },
  cardName: {
    fontFamily: Fonts.jua,
    fontSize: 20,
    lineHeight: 26,
    color: SoftPopColors.text,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  cardNameOff: {
    color: SoftPopColors.textSecondary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: BrandAccent.strong,
  },
  chipLit: {
    backgroundColor: BrandAccent.soft,
    borderColor: BrandAccent.text,
  },
  chipName: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Fonts.jua,
    fontSize: 15,
    lineHeight: 20,
    color: SoftPopColors.text,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  chipRemove: {
    flexShrink: 0,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 20,
    color: SoftPopColors.text,
  },
  cardCount: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
  },
  rate: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
    fontWeight: Platform.OS === 'android' ? 'normal' : '600',
  },
  other: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SoftPopColors.background,
    paddingHorizontal: 16,
  },
  otherText: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SHEET_LINK,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 6,
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: SoftPopColors.background,
  },
  listName: {
    flex: 1,
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.text,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  hint: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
  },
  capHelper: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
    backgroundColor: SoftPopColors.background,
    textAlign: 'center',
    paddingVertical: 4,
    borderRadius: 8,
  },
  note: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: BrandAccent.text,
    textAlign: 'center',
  },
  emptyMessage: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  closeButton: {
    minHeight: MIN_TOUCH_TARGET,
  },
  seal: {
    minHeight: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SealButtonColors.fill,
    paddingHorizontal: 16,
  },
  sealDisabled: {
    backgroundColor: SealButtonColors.disabledFill,
  },
  sealText: {
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SealButtonColors.label,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  sealTextDisabled: {
    color: SealButtonColors.disabledLabel,
  },
  link: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: Fonts.jua,
    fontSize: 15,
    lineHeight: 20,
    color: SHEET_LINK,
  },
  timeName: {
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.text,
    marginBottom: 4,
  },
  timeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timeCol: {
    flex: 1,
  },
  timeLabel: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
    marginTop: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: SoftPopColors.background,
    borderRadius: 16,
  },
  step: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    backgroundColor: 'transparent',
  },
  timeValue: {
    fontFamily: Fonts.jua,
    fontSize: 20,
    lineHeight: 26,
    color: SoftPopColors.text,
  },
  hourRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  hourBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SoftPopColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourText: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
  },
  timeOk: {
    fontFamily: Fonts.jua,
    fontSize: 15,
    lineHeight: 20,
    color: SoftPopColors.success,
    textAlign: 'center',
    marginTop: 4,
  },
});
