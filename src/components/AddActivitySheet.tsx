/**
 * Phone Plan "+ 추가" bottom sheet: pick activity, start time, duration, repeat.
 * Overlaps are shown inline before saving, with a one-tap fix.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UiIcon } from './icons/UiIcon';
import ActivityIcon from './ActivityIcon';
import { useDesignTheme } from '../contexts/ThemeContext';
import { Activity } from '../types';
import { SealButtonColors, SoftPopColors } from '../constants/theme';
import ModalBackdrop, { sheetFrameStyle } from './ModalBackdrop';
import { MODAL_SUPPORTED_ORIENTATIONS, modalStyles } from '../constants/modalStyle';
import { MIN_TOUCH_TARGET } from '../hooks/useLayout';
import {
  DAY_END_MIN, MAX_DURATION, MIN_DURATION, SpanItem, TIME_STEP_MIN,
  clampDuration, defaultStart, formatRange, fromMinutes, validateSlot,
} from '../utils/planList';
import { filterActivities, shouldShowSearch } from '../utils/activityPicker';
import { computeSwipedStartMin, stepStartBy } from '../utils/startTimeSwipe';
import { playSelectionTick } from '../utils/feedback';

type Props = {
  visible: boolean;
  activities: Activity[];
  items: SpanItem[];
  nowMin?: number;
  /** Edit the time of one already placed item. Hides activity picking and repeat. */
  timeOnly?: boolean;
  /** Current start and duration. Used only for the time-only sheet. */
  timeSeed?: { startMin: number; durationMin: number } | null;
  /** Start time to open with (minutes), e.g. the tablet timeline slot that was tapped. */
  startSeed?: number | null;
  onClose: () => void;
  onSave: (activity: Activity, startTime: string, weekdays: boolean) => boolean;
  onManageActivities?: () => void;
  /** Render inside the screen's single host Modal. No second dialog window. */
  embedded?: boolean;
  /** Latest Android BACK / dismiss handler. */
  onBindRequestClose?: (handler: () => void) => void;
};

const STEP_HOUR = 60;

export default function AddActivitySheet({
  visible, activities, items, nowMin, timeOnly, timeSeed, startSeed, onClose, onSave, onManageActivities,
  embedded = false, onBindRequestClose,
}: Props) {
  const { tokens } = useDesignTheme();
  const insets = useSafeAreaInsets();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [duration, setDuration] = useState(30);
  const [start, setStart] = useState(7 * 60);
  const [weekdays, setWeekdays] = useState(false);
  const [query, setQuery] = useState('');
  const { height: winH } = useWindowDimensions();
  // Cap the chip area so time, duration and save stay on screen (about 3 rows on SE)
  const chipMaxH = Math.max(112, Math.min(200, winH * 0.24));
  const shown = useMemo(() => filterActivities(activities, query), [activities, query]);

  useEffect(() => {
    if (!visible) return;
    const first = activities[0] ?? null;
    setActivity(first);
    setWeekdays(false);
    setQuery('');
    if (timeOnly && timeSeed) {
      setDuration(timeSeed.durationMin);
      setStart(timeSeed.startMin);
      return;
    }
    const d = clampDuration(first?.durationMinutes ?? 30);
    setDuration(d);
    setStart(startSeed != null ? startSeed : defaultStart(items, d, nowMin));
  }, [visible, timeOnly, timeSeed?.startMin, timeSeed?.durationMin, startSeed]);

  const result = useMemo(() => validateSlot(items, start, duration), [items, start, duration]);

  const pick = (a: Activity) => {
    setActivity(a);
    setDuration(clampDuration(a.durationMinutes));
  };
  const moveStart = (delta: number) =>
    setStart(s => Math.max(0, Math.min(DAY_END_MIN - TIME_STEP_MIN, s + delta)));
  const save = () => {
    if (!activity || !result.ok) return;
    if (onSave({ ...activity, durationMinutes: duration }, fromMinutes(start), timeOnly ? false : weekdays)) onClose();
  };

  onBindRequestClose?.(onClose);
  const titleRef = useRef<Text>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!visible || !timeOnly) return;
    const frame = requestAnimationFrame(() => {
      const node = findNodeHandle(titleRef.current);
      if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
      AccessibilityInfo.announceForAccessibility('시간 정하기');
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, timeOnly]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 18 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < 48) return;
      onCloseRef.current();
    },
  })).current;

  const startRef = useRef(start);
  startRef.current = start;
  const swipeOriginRef = useRef(start);
  const swipeLastRef = useRef(start);
  const startSwipe = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      swipeOriginRef.current = startRef.current;
      swipeLastRef.current = startRef.current;
    },
    onPanResponderMove: (_, g) => {
      const next = computeSwipedStartMin(swipeOriginRef.current, g.dx);
      if (next === swipeLastRef.current) return;
      swipeLastRef.current = next;
      setStart(next);
      playSelectionTick();
    },
  })).current;

  const onStartAdjust = (event: { nativeEvent: { actionName: string } }) => {
    const name = event.nativeEvent.actionName;
    if (name === 'increment') setStart(s => stepStartBy(s, 1));
    if (name === 'decrement') setStart(s => stepStartBy(s, -1));
  };

  const Step = ({ icon, label, onPress, disabled }: { icon: 'remove' | 'add'; label: string; onPress: () => void; disabled?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [styles.step, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <UiIcon name={icon} size={22} color={SoftPopColors.text} />
    </Pressable>
  );

  const frame = (
      <View style={modalStyles.sheetOverlay}>
      <ModalBackdrop onPress={onClose} />
      <View style={[sheetFrameStyle(insets.bottom), styles.sheet]}>
        <View style={styles.headerRow} {...(timeOnly ? pan.panHandlers : {})} testID={timeOnly ? 'tomorrow-time-header' : undefined}>
          {timeOnly ? (
            <Pressable
              testID="tomorrow-time-back"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="뒤로"
              style={styles.back}
            >
              <UiIcon name="chevron-left" size={28} color={SoftPopColors.text} />
            </Pressable>
          ) : null}
          <Text
            ref={titleRef}
            testID={timeOnly ? 'tomorrow-time-title' : undefined}
            accessibilityRole="header"
            style={[modalStyles.title, styles.titleFlex]}
          >
            {timeOnly ? '시간 정하기' : '활동 추가'}
          </Text>
          {timeOnly ? null : (
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [modalStyles.closeButton, pressed && modalStyles.closeButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel="닫기"
            >
              <UiIcon name="close" size={24} color={SoftPopColors.text} />
            </Pressable>
          )}
        </View>

        {timeOnly ? (
          <Text style={styles.label}>{activity?.name ?? '활동'}</Text>
        ) : (
        <>
        <Text style={styles.label}>활동</Text>
        {activities.length === 0 ? (
          <Pressable style={styles.secondaryBtn} onPress={onManageActivities}>
            <Text style={styles.secondaryText}>활동 탭에서 활동 만들기</Text>
          </Pressable>
        ) : (
          <>
            {shouldShowSearch(activities.length) && (
              <View style={styles.search}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="활동 이름 찾기"
                  placeholderTextColor={SoftPopColors.textSecondary}
                  style={styles.searchInput}
                  returnKeyType="done"
                  accessibilityLabel="활동 이름 찾기"
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery('')} style={styles.searchClear} accessibilityLabel="찾기 지우기">
                    <UiIcon name="cancel" size={20} color={SoftPopColors.textSecondary} />
                  </Pressable>
                )}
              </View>
            )}
            <ScrollView style={{ maxHeight: chipMaxH }} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
              {shown.length === 0 && <Text style={styles.empty}>'{query.trim()}' 활동이 없어요</Text>}
              {shown.map(a => {
                const on = activity?.id === a.id;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => pick(a)}
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={a.name}
                    style={[
                      styles.chip,
                      on
                        ? { backgroundColor: tokens.text.primary, borderColor: tokens.text.primary }
                        : { backgroundColor: tokens.bg.surface, borderColor: tokens.border.subtle },
                    ]}
                  >
                    {on
                      ? <UiIcon name="check" size={16} color="#FFFFFF" />
                      : <ActivityIcon activity={a} size={24} flat={!tokens.tintCards} color={tokens.id === 'kids' ? undefined : '#0F1419'} />}
                    <Text style={[styles.chipText, { color: on ? '#FFFFFF' : tokens.text.primary }]} numberOfLines={1}>{a.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}
        </>
        )}

        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>시작 시간</Text>
            <View style={styles.stepper}>
              <Step icon="remove" label="10분 앞으로" onPress={() => moveStart(-TIME_STEP_MIN)} disabled={start <= 0} />
              <View
                testID="start-time-swipe"
                style={[styles.swipeValue, { borderColor: tokens.border.strong }]}
                {...startSwipe.panHandlers}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="시작 시간"
                accessibilityValue={{ text: fromMinutes(start) }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={onStartAdjust}
              >
                <Text accessible={false} importantForAccessibility="no" style={[styles.swipeChevron, styles.swipeChevronLeft, { color: tokens.text.secondary }]}>‹</Text>
                <Text style={styles.value}>{fromMinutes(start)}</Text>
                <Text accessible={false} importantForAccessibility="no" style={[styles.swipeChevron, styles.swipeChevronRight, { color: tokens.text.secondary }]}>›</Text>
              </View>
              <Step icon="add" label="10분 뒤로" onPress={() => moveStart(TIME_STEP_MIN)} />
            </View>
            <Text style={[styles.swipeHint, { color: tokens.text.secondary }]} numberOfLines={1}>좌우로 밀어 15분 조절</Text>
            <View style={styles.hourRow}>
              <Pressable style={[styles.hourBtn, { backgroundColor: tokens.bg.surface, borderColor: tokens.border.subtle }]} onPress={() => moveStart(-STEP_HOUR)}><Text style={[styles.hourText, { color: tokens.text.primary }]}>1시간 앞</Text></Pressable>
              <Pressable style={[styles.hourBtn, { backgroundColor: tokens.bg.surface, borderColor: tokens.border.subtle }]} onPress={() => moveStart(STEP_HOUR)}><Text style={[styles.hourText, { color: tokens.text.primary }]}>1시간 뒤</Text></Pressable>
            </View>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>걸리는 시간</Text>
            <View style={styles.stepper}>
              <Step icon="remove" label="10분 줄이기" onPress={() => setDuration(d => clampDuration(d - TIME_STEP_MIN))} disabled={duration <= MIN_DURATION} />
              <Text style={styles.value}>{duration}분</Text>
              <Step icon="add" label="10분 늘리기" onPress={() => setDuration(d => clampDuration(d + TIME_STEP_MIN))} disabled={duration >= MAX_DURATION} />
            </View>
          </View>
        </View>

        {timeOnly ? null : (
          <>
            <Text style={styles.label}>반복</Text>
            <View style={styles.segment}>
              {[{ k: false, t: '이날만' }, { k: true, t: '이번 주 월~금' }].map(o => (
                <Pressable
                  key={o.t}
                  onPress={() => setWeekdays(o.k)}
                  accessibilityState={{ selected: weekdays === o.k }}
                  style={[
                    styles.segBtn,
                    weekdays === o.k
                      ? { backgroundColor: tokens.text.primary, borderColor: tokens.text.primary }
                      : { backgroundColor: tokens.bg.surface, borderColor: tokens.border.subtle },
                  ]}
                >
                  {weekdays === o.k ? <UiIcon name="check" size={16} color="#FFFFFF" /> : null}
                  <Text style={[styles.segText, { color: weekdays === o.k ? '#FFFFFF' : tokens.text.primary }]}>{o.t}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {result.ok ? (
          <Text style={styles.okText}>{formatRange(fromMinutes(start), result.endTime)}에 넣어요</Text>
        ) : (
          <View style={styles.warn}>
            <UiIcon name="error-outline" size={20} color={SoftPopColors.error} />
            <Text style={styles.warnText}>{result.message}</Text>
            {result.suggestion !== null && (
              <Pressable style={styles.fixBtn} onPress={() => setStart(result.suggestion as number)}>
                <Text style={styles.fixText}>{fromMinutes(result.suggestion)}로 옮기기</Text>
              </Pressable>
            )}
          </View>
        )}

        <Pressable
          testID={timeOnly ? 'tomorrow-time-save' : undefined}
          onPress={save}
          disabled={!activity || !result.ok}
          accessibilityRole="button"
          accessibilityLabel={timeOnly ? '시간 저장' : '추가하기'}
          accessibilityState={{ disabled: !activity || !result.ok }}
          style={({ pressed }) => [
            styles.saveBtn,
            timeOnly && styles.timeSave,
            (!activity || !result.ok) && (timeOnly ? styles.timeSaveOff : styles.disabled),
            pressed && (activity && result.ok) && styles.pressed,
          ]}
        >
          <Text style={[styles.saveText, timeOnly && (!activity || !result.ok) && styles.timeSaveTextOff]}>
            {timeOnly
              ? '시간 저장'
              : result.ok ? '추가하기' : '겹치지 않는 시간을 골라 주세요'}
          </Text>
        </Pressable>
      </View>
      </View>
  );

  if (embedded) return frame;
  return (
    <Modal visible={visible} transparent animationType="slide" supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS} onRequestClose={onClose}>
      {frame}
    </Modal>
  );
}

const font = { fontFamily: 'System' } as const;
const styles = StyleSheet.create({
  sheet: { gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, minHeight: MIN_TOUCH_TARGET },
  back: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  titleFlex: { flex: 1 },
  label: { ...font, fontSize: 14, color: SoftPopColors.textSecondary, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH_TARGET, paddingLeft: 12, borderRadius: 14, backgroundColor: SoftPopColors.background },
  searchInput: { ...font, flex: 1, fontSize: 16, color: SoftPopColors.text, paddingVertical: 8 },
  searchClear: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  empty: { ...font, fontSize: 14, color: SoftPopColors.textSecondary, paddingVertical: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: 8, borderRadius: 22, backgroundColor: SoftPopColors.background, maxWidth: 160, borderWidth: 1, borderColor: 'transparent' },
  chipOn: { backgroundColor: SoftPopColors.primary, borderColor: SoftPopColors.text },
  chipText: { ...font, fontSize: 14, color: SoftPopColors.text, flexShrink: 1 },
  chipTextOn: { color: SoftPopColors.white },
  row: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: SoftPopColors.background, borderRadius: 16 },
  step: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  value: { ...font, fontSize: 20, color: SoftPopColors.text, fontVariant: ['tabular-nums'] },
  swipeValue: { flex: 1, alignSelf: 'stretch', marginVertical: 4, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  swipeChevron: { ...font, position: 'absolute', top: 0, bottom: 0, fontSize: 14, lineHeight: 36, textAlign: 'center', width: 12, opacity: 0.7 },
  swipeChevronLeft: { left: 0 },
  swipeChevronRight: { right: 0 },
  swipeHint: { ...font, fontSize: 13, textAlign: 'center', marginTop: 4 },
  hourRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  hourBtn: { flex: 1, minHeight: MIN_TOUCH_TARGET, borderRadius: 12, borderWidth: 1, borderColor: SoftPopColors.background, alignItems: 'center', justifyContent: 'center' },
  hourText: { ...font, fontSize: 13, color: SoftPopColors.textSecondary },
  segment: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, flexDirection: 'row', gap: 6, minHeight: MIN_TOUCH_TARGET, borderRadius: 14, borderWidth: 1, backgroundColor: SoftPopColors.background, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: SoftPopColors.secondary },
  segText: { ...font, fontSize: 15, color: SoftPopColors.text },
  okText: { ...font, fontSize: 15, color: SoftPopColors.success, textAlign: 'center', marginTop: 4 },
  warn: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, backgroundColor: SoftPopColors.todaySurface, borderRadius: 12, padding: 8 },
  warnText: { ...font, fontSize: 14, color: SoftPopColors.error, flex: 1 },
  fixBtn: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: 12, borderRadius: 12, backgroundColor: SoftPopColors.white, borderWidth: 1, borderColor: SoftPopColors.error, justifyContent: 'center' },
  fixText: { ...font, fontSize: 14, color: SoftPopColors.error },
  saveBtn: { minHeight: 52, borderRadius: 18, backgroundColor: SoftPopColors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  timeSave: { backgroundColor: SealButtonColors.fill },
  timeSaveOff: { backgroundColor: SealButtonColors.disabledFill },
  saveText: { ...font, fontSize: 17, color: SoftPopColors.white },
  timeSaveTextOff: { color: SealButtonColors.disabledLabel },
  secondaryBtn: { minHeight: MIN_TOUCH_TARGET, borderRadius: 14, borderWidth: 1, borderColor: SoftPopColors.primary, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...font, fontSize: 15, color: SoftPopColors.primary },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
