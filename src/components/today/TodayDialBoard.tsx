import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import type { ClockSide } from '../../utils/clockPosition';
import {
  TABLET_CLOCK_RATIO,
  TABLET_LIST_RATIO,
  completionCountLabel,
  currentDialItem,
  dateHeaderLabel,
  dayClockViewport,
  focusKindForSlot,
  focusMinuteForSlot,
  itemFromSchedule,
  layoutTodayMode,
  overviewClockSize,
  nextSlotAfter,
  nowMinutes,
  slotAtMinute,
  snapBackState,
  type DialItem,
} from '../../utils/todayDial';
import { setTodayDeskFocusActive } from '../../utils/todayChrome';
import DayClockOverview from './DayClockOverview';
import DeskFocusClock from './DeskFocusClock';
import TodayFocusStage from './TodayFocusStage';
import TodayTimelinePanel from './TodayTimelinePanel';
import VerticalRotatingDial from './VerticalRotatingDial';

type ScheduleLike = {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  activity?: { name?: string; category?: string; emojiKey?: string } | null;
};

type Props = {
  width: number;
  height: number;
  selectedDate: Date;
  items: ScheduleLike[];
  now: Date;
  viewingToday: boolean;
  completedCount: number;
  totalCount: number;
  clockSide: ClockSide;
  bottomInset: number;
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
  onEdit: (id: string) => void;
  onAdd: (startMin?: number) => void;
  onOpenDate: () => void;
  tomorrowLabel?: string | null;
  onTomorrow?: () => void;
};

export default function TodayDialBoard({
  width,
  height,
  selectedDate,
  items,
  now,
  viewingToday,
  completedCount,
  totalCount,
  clockSide,
  bottomInset,
  onComplete,
  onUndo,
  onEdit,
  onAdd,
  onOpenDate,
  tomorrowLabel,
  onTomorrow,
}: Props) {
  const { tokens } = useDesignTheme();
  const mode = layoutTodayMode(width, height);
  const dialItems: DialItem[] = useMemo(() => items.map(itemFromSchedule), [items]);
  const nowMin = nowMinutes(now);
  const [focusMin, setFocusMin] = useState(nowMin);
  const [overview, setOverview] = useState(false);
  const [deskFocus, setDeskFocus] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (viewingToday) setFocusMin(nowMin);
  }, [viewingToday, selectedDate]);

  useEffect(() => {
    if (!viewingToday) return;
    const snap = snapBackState(focusMin, nowMin);
    if (!snap.visible) setFocusMin(nowMin);
  }, [nowMin, viewingToday]);

  const slot = slotAtMinute(dialItems, viewingToday ? focusMin : (dialItems[0]?.startMin ?? 8 * 60));
  const kind = focusKindForSlot(slot, nowMin, viewingToday);
  const focusedItem = slot.kind === 'item' ? slot.item : null;
  const nextItem = nextSlotAfter(dialItems, slot.endMin);
  const snap = viewingToday ? snapBackState(focusMin, nowMin) : { visible: false, direction: null, label: '' };
  const current = currentDialItem(dialItems, nowMin);

  useEffect(() => {
    if (focusedItem) setSelectedId(focusedItem.id);
  }, [focusedItem?.id]);

  useEffect(() => {
    setTodayDeskFocusActive(deskFocus);
    return () => setTodayDeskFocusActive(false);
  }, [deskFocus]);

  const header = (
    <View style={styles.header}>
      <Pressable onPress={onOpenDate} accessibilityRole="button" accessibilityLabel="날짜 고르기" style={styles.dateHit}>
        <Text style={[styles.todayWord, { color: tokens.text.primary }]}>{viewingToday ? '오늘' : '일정'}</Text>
        <Text style={[styles.dateMeta, { color: tokens.text.secondary }]}>{dateHeaderLabel(selectedDate)}</Text>
        {totalCount > 0 ? (
          <Text style={[styles.count, { color: tokens.text.secondary }]}>{completionCountLabel(completedCount, totalCount)}</Text>
        ) : null}
      </Pressable>
      <View style={styles.headerActions}>
        {mode === 'tabletSplit' && tomorrowLabel && onTomorrow ? (
          <Pressable
            onPress={onTomorrow}
            accessibilityRole="button"
            accessibilityLabel={tomorrowLabel}
            style={[styles.toggle, { borderColor: tokens.border.subtle }]}
          >
            <Text style={[styles.toggleText, { color: tokens.text.primary }]}>{tomorrowLabel}</Text>
          </Pressable>
        ) : null}
        {mode === 'phone' ? (
          <Pressable
            onPress={() => setOverview(v => !v)}
            accessibilityRole="button"
            accessibilityLabel={overview ? '세로 시계' : '24시간'}
            style={[styles.toggle, { borderColor: tokens.border.subtle }]}
          >
            <Text style={[styles.toggleText, { color: tokens.text.primary }]}>{overview ? '세로 시계' : '24시간'}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setDeskFocus(true)}
            accessibilityRole="button"
            accessibilityLabel="집중 시계"
            style={[styles.toggle, { borderColor: tokens.border.subtle }]}
          >
            <Text style={[styles.toggleText, { color: tokens.text.primary }]}>집중 시계</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const stage = (compact = false) => (
    <TodayFocusStage
      slot={slot}
      kind={kind}
      nowMin={nowMin}
      nextItem={nextItem}
      viewingToday={viewingToday}
      compact={compact}
      onComplete={() => focusedItem && onComplete(focusedItem.id)}
      onUndo={() => focusedItem && onUndo(focusedItem.id)}
      onEdit={() => focusedItem && onEdit(focusedItem.id)}
      onFill={() => onAdd(slot.startMin)}
    />
  );

  if (deskFocus && mode !== 'phone') {
    const deskView = dayClockViewport(width - 48, height - 80);
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        <View style={styles.header}>
          <View style={styles.dateHit}>
            <Text style={[styles.dateMeta, { color: tokens.text.secondary }]}>{dateHeaderLabel(selectedDate)}</Text>
            {totalCount > 0 ? (
              <Text style={[styles.count, { color: tokens.text.secondary }]}>{completionCountLabel(completedCount, totalCount)}</Text>
            ) : null}
          </View>
        </View>
        <DeskFocusClock
          size={deskView.size}
          items={dialItems}
          nowMin={nowMin}
          viewingToday={viewingToday}
          onComplete={() => current && onComplete(current.id)}
          onBack={() => setDeskFocus(false)}
        />
      </View>
    );
  }

  if (mode === 'tabletSplit') {
    const clockColW = width * TABLET_CLOCK_RATIO;
    const clockView = dayClockViewport(clockColW, height - 120);
    const clockSize = clockView.size;
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        {header}
        <View style={styles.split}>
          <View style={[styles.clockCol, { width: `${TABLET_CLOCK_RATIO * 100}%`, paddingHorizontal: clockView.pad }]}>
            <DayClockOverview
              size={clockSize}
              items={dialItems}
              nowMin={nowMin}
              focusId={selectedId ?? current?.id}
              viewingToday={viewingToday}
              onPressItem={(id) => {
                setSelectedId(id);
                const found = dialItems.find(item => item.id === id);
                if (found) setFocusMin(focusMinuteForSlot({ kind: 'item', startMin: found.startMin, endMin: found.endMin, item: found }));
              }}
              center={(
                <View style={styles.splitCenter}>
                  <Text
                    style={[styles.splitNow, { color: tokens.text.primary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {current ? `지금 ${current.name}` : '빈 시간'}
                  </Text>
                  {current ? (
                    <Text style={[styles.splitRemain, { color: tokens.text.secondary }]}>
                      {`${Math.max(0, current.endMin - nowMin)}분 남음`}
                    </Text>
                  ) : null}
                  {current && current.status !== 'completed' ? (
                    <Pressable
                      onPress={() => onComplete(current.id)}
                      accessibilityRole="button"
                      accessibilityLabel="완료했어요"
                      style={[styles.splitCta, { backgroundColor: tokens.action.primary }]}
                    >
                      <Text style={[styles.splitCtaText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
                    </Pressable>
                  ) : null}
                </View>
              )}
            />
          </View>
          <View style={[styles.rule, { backgroundColor: tokens.border.subtle }]} />
          <View style={{ width: `${TABLET_LIST_RATIO * 100}%` }}>
            <TodayTimelinePanel
              items={dialItems}
              nowMin={nowMin}
              selectedId={selectedId}
              viewingToday={viewingToday}
              onSelect={(id) => {
                setSelectedId(id);
                const found = dialItems.find(item => item.id === id);
                if (found) setFocusMin((found.startMin + found.endMin) / 2);
              }}
              onToggle={(id) => {
                const found = dialItems.find(item => item.id === id);
                if (!found) return;
                if (found.status === 'completed') onUndo(id);
                else onComplete(id);
              }}
              onAdd={() => onAdd()}
              onFill={(startMin) => onAdd(startMin)}
            />
          </View>
        </View>
      </View>
    );
  }

  const bodyHeight = Math.max(320, height - 120 - bottomInset);

  if (mode === 'tabletStack' || overview) {
    const clockSize = overviewClockSize(mode === 'tabletStack' ? 'tabletStack' : 'phone', width);
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        {header}
        <ScrollView
          contentContainerStyle={[styles.stack, mode === 'tabletStack' && styles.stackTight]}
          showsVerticalScrollIndicator={false}
        >
          <DayClockOverview
            size={clockSize}
            items={dialItems}
            nowMin={nowMin}
            focusId={focusedItem?.id ?? current?.id}
            viewingToday={viewingToday}
            onPressItem={(id) => {
              const found = dialItems.find(item => item.id === id);
              if (found) setFocusMin((found.startMin + found.endMin) / 2);
            }}
            center={(
              <View style={styles.splitCenter}>
                <Text
                  style={[styles.splitNow, { color: tokens.text.primary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {current ? `지금 ${current.name}` : (focusedItem?.name ?? '빈 시간')}
                </Text>
                {mode === 'tabletStack' && current ? (
                  <Text style={[styles.splitRemain, { color: tokens.text.secondary }]}>
                    {`${Math.max(0, current.endMin - nowMin)}분 남음`}
                  </Text>
                ) : null}
                {mode === 'tabletStack' && current && current.status !== 'completed' ? (
                  <Pressable
                    onPress={() => onComplete(current.id)}
                    accessibilityRole="button"
                    accessibilityLabel="완료했어요"
                    style={[styles.splitCta, { backgroundColor: tokens.action.primary }]}
                  >
                    <Text style={[styles.splitCtaText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          />
          {mode === 'tabletStack' ? null : stage(true)}
          {mode === 'tabletStack' ? (
            <TodayTimelinePanel
              fill={false}
              items={dialItems}
              nowMin={nowMin}
              selectedId={selectedId}
              viewingToday={viewingToday}
              onSelect={(id) => {
                setSelectedId(id);
                const found = dialItems.find(item => item.id === id);
                if (found) setFocusMin((found.startMin + found.endMin) / 2);
              }}
              onToggle={(id) => {
                const found = dialItems.find(item => item.id === id);
                if (!found) return;
                if (found.status === 'completed') onUndo(id);
                else onComplete(id);
              }}
              onAdd={() => onAdd()}
              onFill={(startMin) => onAdd(startMin)}
            />
          ) : null}
        </ScrollView>
        {mode === 'tabletStack' ? null : (
        <View style={[styles.bottomBar, clockSide === 'left' && styles.bottomBarLeft, { paddingBottom: 16, marginBottom: 8 }]}>
          <Pressable
            onPress={() => onAdd()}
            accessibilityRole="button"
            accessibilityLabel="일정 추가"
            style={[styles.addPill, { borderColor: tokens.border.subtle }]}
          >
            <Text style={[styles.addPillText, { color: tokens.text.primary }]}>+ 일정</Text>
          </Pressable>
        </View>
        )}
      </View>
    );
  }

  const dialFirst = clockSide === 'left';
  return (
    <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
      {header}
      <View style={[styles.phoneBody, { height: bodyHeight }]}>
        <View
          pointerEvents="box-none"
          style={[styles.focusCol, { width: width * 0.62 }, dialFirst && styles.focusColRight]}
        >
          {stage()}
        </View>
        <View style={styles.dialAbs} pointerEvents="box-none">
          <VerticalRotatingDial
            width={width}
            height={bodyHeight}
            items={dialItems}
            focusMin={focusMin}
            nowMin={nowMin}
            side={clockSide}
            viewingToday={viewingToday}
            onFocusMin={setFocusMin}
          />
        </View>
      </View>
      <View style={[styles.bottomBar, clockSide === 'left' && styles.bottomBarLeft, { paddingBottom: 8 }]}>
        <Pressable
          onPress={() => onAdd()}
          accessibilityRole="button"
          accessibilityLabel="일정 추가"
          style={[styles.addPill, { borderColor: tokens.border.subtle }]}
        >
          <Text style={[styles.addPillText, { color: tokens.text.primary }]}>+ 일정</Text>
        </Pressable>
        {snap.visible ? (
          <Pressable
            onPress={() => setFocusMin(nowMin)}
            accessibilityRole="button"
            accessibilityLabel={snap.label}
            style={[styles.nowPill, { backgroundColor: tokens.action.primary }]}
          >
            <Text style={[styles.nowPillText, { color: tokens.action.onPrimary }]}>{snap.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 16,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 5,
    backgroundColor: '#FFFFFF',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateHit: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    minHeight: MIN_TOUCH_TARGET,
    flexShrink: 1,
  },
  todayWord: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
  },
  dateMeta: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
  },
  count: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  toggle: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  toggleText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  phoneBody: {
    flexDirection: 'row',
    overflow: 'hidden',
    paddingTop: 8,
  },
  focusCol: {
    zIndex: 2,
    backgroundColor: '#FFFFFF',
  },
  focusColRight: {
    marginLeft: '38%',
  },
  dialAbs: {
    ...StyleSheet.absoluteFillObject,
  },
  dialAbsLeft: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    minHeight: MIN_TOUCH_TARGET,
  },
  bottomBarLeft: {
    flexDirection: 'row-reverse',
  },
  addPill: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  addPillText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  nowPill: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  nowPillText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  split: {
    flex: 1,
    flexDirection: 'row',
  },
  clockCol: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  rule: {
    width: 1,
  },
  splitCenter: {
    alignItems: 'center',
    gap: 8,
  },
  splitNow: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
  splitRemain: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  splitCta: {
    minHeight: 44,
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  splitCtaText: {
    fontSize: 15,
    fontWeight: '600',
  },
  stack: {
    alignItems: 'center',
    paddingBottom: 16,
    gap: 12,
  },
  stackTight: {
    gap: 8,
    paddingTop: 4,
  },
});
