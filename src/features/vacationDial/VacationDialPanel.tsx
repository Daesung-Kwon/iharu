import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { useMinuteClock } from '../../hooks/useMinuteClock';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import type { Activity, ScheduleItem } from '../../types';
import { playSelectionTick } from '../../utils/feedback';
import { fromMinutes } from '../../utils/planList';
import {
  cameraForSlice,
  defaultCameraMode,
  focusCamera,
  overviewCamera,
  type DialCamera,
} from './camera';
import {
  CLOCK_LABEL,
  EDIT_ACTION,
  EMPTY_CLOCK_TITLE,
  EMPTY_PRESET_CTA,
  GAP_ACTION,
  NOW_VIEW_LABEL,
  OVERVIEW_LABEL,
  PRESET_MENU_LABEL,
  nextSummaryLine,
} from './focus';
import { buildDialModel, findSliceAtMinute, type DialSlice } from './geometry';
import {
  clockFitForAvailable,
  clockShowsBottomBar,
  clockShowsNextBar,
  clockShowsScheduleSummary,
  clockSummaryLineCount,
} from './layout';
import { categoryBarColor } from '../../constants/designTokens';
import {
  PRESET_APPLY,
  PRESET_CANCEL,
  PRESET_CONFIRM_TITLE,
  PRESET_FILL,
  PRESET_REPLACE,
  VACATION_PRESETS,
  planPresetApplication,
  presetConfirmMessage,
  type VacationPreset,
} from './presets';
import VacationDial from './VacationDial';

type Props = {
  width: number;
  height: number;
  items: ScheduleItem[];
  activities: Activity[];
  isToday: boolean;
  canEdit: boolean;
  pastEmpty: boolean;
  bottomInset?: number;
  onAddAt: (startMin: number) => void;
  onEditItem: (item: ScheduleItem) => void;
  onApplyPreset: (preset: VacationPreset, mode: 'replace' | 'fill') => void;
};

function nowMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export default function VacationDialPanel({
  width,
  height,
  items,
  activities,
  isToday,
  canEdit,
  pastEmpty,
  bottomInset = 0,
  onAddAt,
  onEditItem,
  onApplyPreset,
}: Props) {
  const { tokens } = useDesignTheme();
  const reduceMotion = useReduceMotion();
  const clock = useMinuteClock(isToday);
  const nowMin = isToday ? nowMinutes(clock) : null;
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const availableHeight = Math.max(0, (measuredHeight || height) - bottomInset);
  const layout = clockFitForAvailable(width, availableHeight, items.length === 0, height);
  const shortScreen = width <= 375 || height <= 700;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<'overview' | 'focus'>(defaultCameraMode(isToday));
  const [focusedId, setFocusedId] = useState<string | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    setMode(defaultCameraMode(isToday));
    setFocusedId(null);
  }, [isToday]);

  const model = useMemo(() => {
    try {
      return buildDialModel(items.map(item => ({
        id: item.id,
        startTime: item.startTime,
        endTime: item.endTime,
        durationMinutes: item.activity?.durationMinutes,
        orderIndex: item.orderIndex,
        name: item.activity?.name,
        category: item.activity?.category,
        emojiKey: item.activity?.emojiKey,
      })));
    } catch {
      setError(true);
      return buildDialModel([]);
    }
  }, [items]);

  const currentSlice = useMemo(() => {
    if (focusedId) {
      return model.slices.find(slice => slice.id === focusedId) ?? null;
    }
    if (nowMin != null) return findSliceAtMinute(model, nowMin);
    return model.activities[0] ?? model.gaps[0] ?? null;
  }, [focusedId, model, nowMin]);

  const viewport = {
    width: layout.clipWidth,
    height: layout.clipHeight,
  };

  const camera: DialCamera = useMemo(() => {
    const frame = { viewport, dialSize: layout.dialSize };
    if (mode === 'overview' || !currentSlice) return overviewCamera(frame, nowMin ?? 0);
    if (focusedId) return cameraForSlice(frame, currentSlice);
    return focusCamera(frame, nowMin ?? currentSlice.midMinute, currentSlice.durationMin);
  }, [mode, currentSlice, focusedId, layout.dialSize, nowMin, viewport.height, viewport.width]);

  const nextActivity = useMemo(() => {
    const from = nowMin ?? 0;
    return [...model.activities]
      .sort((a, b) => a.startMin - b.startMin)
      .find(slice => slice.startMin > from) ?? null;
  }, [model.activities, nowMin]);

  const toggleMode = () => {
    playSelectionTick();
    setMode(current => (current === 'overview' ? 'focus' : 'overview'));
    if (mode === 'overview') setFocusedId(null);
  };

  const onSlicePress = (slice: DialSlice) => {
    playSelectionTick();
    setFocusedId(slice.id);
    setMode('focus');
  };

  const confirmPreset = (preset: VacationPreset) => {
    if (!canEdit) return;
    Alert.alert(
      PRESET_CONFIRM_TITLE,
      presetConfirmMessage(preset.title, items.length),
      items.length > 0
        ? [
          { text: PRESET_CANCEL, style: 'cancel' },
          { text: PRESET_FILL, onPress: () => onApplyPreset(preset, 'fill') },
          { text: PRESET_REPLACE, style: 'destructive', onPress: () => onApplyPreset(preset, 'replace') },
        ]
        : [
          { text: PRESET_CANCEL, style: 'cancel' },
          { text: PRESET_APPLY, onPress: () => onApplyPreset(preset, 'replace') },
        ],
    );
  };

  const editingItem = currentSlice?.kind === 'activity'
    ? items.find(item => item.id === currentSlice.sourceId) ?? null
    : null;

  if (!ready || measuredHeight <= 0) {
    return (
      <View
        testID="vacation-dial-loading"
        onLayout={event => setMeasuredHeight(event.nativeEvent.layout.height)}
        style={[styles.shell, { paddingHorizontal: layout.pad, paddingBottom: bottomInset }]}
      >
        <View style={[styles.skeleton, { width: layout.dialSize, height: layout.dialSize, borderColor: tokens.border.subtle, backgroundColor: tokens.bg.surface }]} />
        <View style={[styles.skeletonBar, { backgroundColor: tokens.bg.surface, borderColor: tokens.border.subtle }]} />
      </View>
    );
  }

  if (error) {
    return (
      <View testID="vacation-dial-error" style={[styles.shell, { paddingHorizontal: layout.pad }]}>
        <Text style={[styles.errorTitle, { color: tokens.text.primary }]}>시계를 불러오지 못했어요</Text>
        <Pressable
          onPress={() => setError(false)}
          accessibilityRole="button"
          accessibilityLabel="다시 시도"
          style={[styles.primary, { backgroundColor: tokens.action.primary }]}
        >
          <Text style={[styles.primaryText, { color: tokens.action.onPrimary }]}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }

  const emptyCompact = items.length === 0 && shortScreen;
  const showSummary = clockShowsScheduleSummary(width, height, layout.twoColumn) && items.length > 0;
  const focusBlock = (
    <View testID="vacation-dial-focus" style={[styles.focusBlock, (shortScreen || showSummary) && styles.focusBlockShort]}>
      {items.length === 0 ? (
        <Text style={[styles.focusTitle, { color: tokens.text.primary }]}>{EMPTY_CLOCK_TITLE}</Text>
      ) : null}
      {currentSlice?.kind === 'gap' || items.length === 0 ? (
        <>
          {canEdit && items.length === 0 && !pastEmpty ? (
            <Pressable
              onPress={() => confirmPreset(VACATION_PRESETS[0])}
              accessibilityRole="button"
              accessibilityLabel={EMPTY_PRESET_CTA}
              style={[styles.primary, { backgroundColor: tokens.action.primary }]}
            >
              <Text style={[styles.primaryText, { color: tokens.action.onPrimary }]}>{EMPTY_PRESET_CTA}</Text>
            </Pressable>
          ) : null}
          {canEdit ? (
            emptyCompact ? (
              <Pressable
                onPress={() => onAddAt(currentSlice?.kind === 'gap' ? currentSlice.startMin : (nowMin ?? 9 * 60))}
                accessibilityRole="button"
                accessibilityLabel={GAP_ACTION}
                style={styles.directAdd}
              >
                <Text style={[styles.directAddText, { color: tokens.text.primary }]}>+ 직접 추가</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => onAddAt(currentSlice?.kind === 'gap' ? currentSlice.startMin : (nowMin ?? 9 * 60))}
                accessibilityRole="button"
                accessibilityLabel={GAP_ACTION}
                style={[styles.primary, { backgroundColor: tokens.action.primary }]}
              >
                <Text style={[styles.primaryText, { color: tokens.action.onPrimary }]}>{GAP_ACTION}</Text>
              </Pressable>
            )
          ) : null}
        </>
      ) : currentSlice ? (
        <>
          {canEdit && editingItem ? (
            <Pressable
              onPress={() => onEditItem(editingItem)}
              accessibilityRole="button"
              accessibilityLabel={EDIT_ACTION}
              style={[styles.secondary, { borderColor: tokens.border.strong }]}
            >
              <Text style={[styles.secondaryText, { color: tokens.text.primary }]}>{EDIT_ACTION}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const openPresetMenu = () => {
    if (!canEdit) return;
    Alert.alert(
      PRESET_MENU_LABEL,
      '넣을 방학 하루를 고르세요',
      [
        { text: PRESET_CANCEL, style: 'cancel' },
        ...VACATION_PRESETS.map(preset => ({
          text: preset.title,
          onPress: () => confirmPreset(preset),
        })),
      ],
    );
  };

  const presetRow = canEdit ? (
    <View style={styles.presetRow}>
      {items.length === 0 && !pastEmpty ? (
        <>
          <Pressable
            onPress={() => confirmPreset(VACATION_PRESETS[0])}
            accessibilityRole="button"
            accessibilityLabel={EMPTY_PRESET_CTA}
            style={[styles.primary, { backgroundColor: tokens.action.primary }]}
          >
            <Text style={[styles.primaryText, { color: tokens.action.onPrimary }]}>{EMPTY_PRESET_CTA}</Text>
          </Pressable>
          {VACATION_PRESETS.map(preset => (
            <Pressable
              key={preset.id}
              onPress={() => confirmPreset(preset)}
              accessibilityRole="button"
              accessibilityLabel={preset.title}
              style={[styles.presetChip, { borderColor: tokens.border.strong }]}
            >
              <Text style={[styles.presetTitle, { color: tokens.text.primary }]}>{preset.title}</Text>
            </Pressable>
          ))}
        </>
      ) : (
        <Pressable
          onPress={openPresetMenu}
          accessibilityRole="button"
          accessibilityLabel={PRESET_MENU_LABEL}
          style={[styles.presetChip, { borderColor: tokens.border.strong }]}
        >
          <Text style={[styles.presetTitle, { color: tokens.text.primary }]}>{PRESET_MENU_LABEL}</Text>
        </Pressable>
      )}
    </View>
  ) : null;

  const orderedItems = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const summaryItems = (() => {
    if (!showSummary) return [];
    const activeIndex = Math.max(0, orderedItems.findIndex(item => item.id === currentSlice?.sourceId || item.id === nextActivity?.sourceId));
    return orderedItems.slice(activeIndex, activeIndex + clockSummaryLineCount(width, height, layout.twoColumn));
  })();

  const scheduleFlow = items.length > 0 ? (
    <View testID="vacation-dial-flow" style={styles.flow}>
      {orderedItems.map(item => {
          const active = currentSlice?.sourceId === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                const slice = model.activities.find(row => row.sourceId === item.id);
                if (slice) onSlicePress(slice);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.activity?.name ?? '활동'} ${item.startTime}`}
              style={[styles.flowRow, active && { backgroundColor: tokens.bg.surface }]}
            >
              <View style={[styles.flowBar, { backgroundColor: categoryBarColor(item.activity?.category) }]} />
              <Text style={[styles.flowTime, { color: tokens.text.secondary }]}>{item.startTime}</Text>
              <Text numberOfLines={1} style={[styles.flowName, { color: tokens.text.primary, fontWeight: active ? '700' : '600' }]}>
                {item.activity?.name ?? '활동'}
              </Text>
            </Pressable>
          );
        })}
    </View>
  ) : null;

  const bottomBar = (
    <View testID="vacation-dial-bar" style={[styles.bottomBar, { borderColor: tokens.border.subtle }]}>
      <Text numberOfLines={1} style={[styles.nextLine, { color: tokens.text.primary }]}>
        {nextActivity
          ? nextSummaryLine(nextActivity.name ?? '활동', fromMinutes(nextActivity.startMin))
          : CLOCK_LABEL}
      </Text>
      <Pressable
        onPress={toggleMode}
        accessibilityRole="button"
        accessibilityLabel={mode === 'overview' ? NOW_VIEW_LABEL : OVERVIEW_LABEL}
        style={styles.toggle}
      >
        <Text style={[styles.toggleText, { color: tokens.text.primary }]}>
          {mode === 'overview' ? NOW_VIEW_LABEL : OVERVIEW_LABEL}
        </Text>
      </Pressable>
    </View>
  );

  const dial = (
    <View
      testID="vacation-dial-clip"
      style={[styles.clip, { width: viewport.width, height: viewport.height }]}
    >
      <VacationDial
        model={model}
        camera={camera}
        viewport={viewport}
        nowMin={nowMin}
        focusedId={currentSlice?.id ?? null}
        centerMode={mode}
        scheduleCount={items.length}
        reduceMotion={reduceMotion}
        onSlicePress={onSlicePress}
        onToggleMode={toggleMode}
        onPinchEnd={(nextScale) => {
          playSelectionTick();
          setMode(nextScale < 1.02 ? 'overview' : 'focus');
        }}
      />
    </View>
  );

  if (layout.twoColumn) {
    return (
      <View
        testID="vacation-dial-panel"
        onLayout={event => setMeasuredHeight(event.nativeEvent.layout.height)}
        style={[styles.twoCol, { paddingHorizontal: layout.pad, paddingBottom: bottomInset }]}
      >
        <View style={[styles.leftCol, { width: `${layout.dialShare * 100}%` }]}>
          {dial}
          {clockShowsBottomBar(items.length) ? bottomBar : null}
        </View>
        <View style={[styles.sidePanel, { width: `${layout.panelShare * 100}%`, borderLeftColor: tokens.border.subtle }]}>
          {focusBlock}
          {scheduleFlow}
          {presetRow}
        </View>
      </View>
    );
  }

  return (
    <View
      testID="vacation-dial-panel"
      onLayout={event => setMeasuredHeight(event.nativeEvent.layout.height)}
      style={[styles.shell, { paddingHorizontal: layout.pad, paddingBottom: bottomInset }]}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollInner}
        showsVerticalScrollIndicator={false}
      >
        {dial}
        {focusBlock}
        {showSummary ? (
          <View testID="vacation-dial-summary" style={[styles.flow, styles.summaryCompact, width >= 600 && styles.summaryRoomy]}>
            {summaryItems.map(item => {
              const active = currentSlice?.sourceId === item.id || nextActivity?.sourceId === item.id;
              return (
                <View key={item.id} style={[styles.flowRow, styles.summaryRow]}>
                  <View style={[styles.flowBar, { backgroundColor: categoryBarColor(item.activity?.category) }]} />
                  <Text style={[styles.flowTime, { color: tokens.text.secondary }]}>{item.startTime}</Text>
                  <Text numberOfLines={1} style={[styles.flowName, { color: tokens.text.primary, fontWeight: active ? '700' : '600' }]}>
                    {item.activity?.name ?? '활동'}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
        {items.length === 0 && !shortScreen ? presetRow : null}
      </ScrollView>
      {clockShowsBottomBar(items.length) ? (
        clockShowsNextBar(width, height, items.length) || !showSummary ? bottomBar : (
          <View testID="vacation-dial-bar" style={[styles.bottomBar, { borderColor: tokens.border.subtle }]}>
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={toggleMode}
              accessibilityRole="button"
              accessibilityLabel={mode === 'overview' ? NOW_VIEW_LABEL : OVERVIEW_LABEL}
              style={styles.toggle}
            >
              <Text style={[styles.toggleText, { color: tokens.text.primary }]}>
                {mode === 'overview' ? NOW_VIEW_LABEL : OVERVIEW_LABEL}
              </Text>
            </Pressable>
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollInner: {
    alignItems: 'center',
    gap: 4,
    paddingBottom: 4,
  },
  twoCol: {
    flex: 1,
    flexDirection: 'row',
    gap: 16,
  },
  leftCol: {
    flex: 1,
    justifyContent: 'flex-start',
    gap: 12,
  },
  clip: {
    overflow: 'hidden',
    alignSelf: 'center',
  },
  focusBlock: {
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  focusBlockShort: {
    minHeight: 0,
    gap: 4,
    paddingBottom: 4,
  },
  directAdd: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  directAddText: {
    fontSize: 16,
    fontWeight: '600',
  },
  focusTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  remain: {
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bottomBar: {
    width: '100%',
    minHeight: MIN_TOUCH_TARGET,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 12,
  },
  nextLine: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  toggle: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  toggleText: {
    fontSize: 15,
    fontWeight: '600',
  },
  presetRow: {
    width: '100%',
    gap: 8,
  },
  presetChip: {
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  presetTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  primary: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondary: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontSize: 16,
    fontWeight: '600',
  },
  skeleton: {
    borderRadius: 160,
    borderWidth: 1,
  },
  skeletonBar: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  sidePanel: {
    borderLeftWidth: 1,
    paddingLeft: 16,
    gap: 16,
    justifyContent: 'flex-start',
  },
  flow: {
    width: '100%',
    gap: 4,
  },
  summaryCompact: {
    gap: 0,
    marginTop: 0,
  },
  summaryRoomy: {
    paddingHorizontal: 24,
    gap: 4,
    marginTop: 4,
  },
  summaryRow: {
    minHeight: 32,
    paddingVertical: 2,
  },
  flowRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  flowBar: {
    width: 4,
    height: 24,
    borderRadius: 2,
  },
  flowTime: {
    width: 48,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  flowName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});
