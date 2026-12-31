import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  completionCountLabel,
  currentDialItem,
  dateHeaderLabel,
  focusKindForSlot,
  focusMinuteForSlot,
  gapFillSlots,
  itemFromSchedule,
  layoutTodayMode,
  overviewClockSize,
  phoneClockViewSize,
  tabletClockType,
  tabletDialRenderDiameter,
  tabletSplitClockWidth,
  TODAY_PHONE_CLOCK_TOP_INSET,
  phoneOverviewScrollBottomInset,
  nextSlotAfter,
  nowMinutes,
  slotAtMinute,
  emptySlotFocusModel,
  remainingCopy,
  PHONE_CENTER_BUTTON_HEIGHT,
  PHONE_CENTER_BUTTON_MIN_WIDTH,
  PHONE_CENTER_REMAINING_SIZE,
  PHONE_CENTER_STACK_HEIGHT,
  PHONE_CENTER_STACK_WIDTH,
  PHONE_CENTER_TITLE_MIN,
  PHONE_CENTER_TITLE_SIZE,
  snapBackState,
  type DialItem,
} from '../../utils/todayDial';
import { setTodayDeskFocusActive } from '../../utils/todayChrome';
import DayClockOverview from './DayClockOverview';
import DeskFocusClock from './DeskFocusClock';
import TodayFocusStage from './TodayFocusStage';
import TodayTimelinePanel from './TodayTimelinePanel';
import PhoneDayDial, { type PhoneDialSelection } from './PhoneDayDial';
import PhoneFocusList from './PhoneFocusList';
import TomorrowPrepCard from './TomorrowPrepCard';
import { HaruSun } from '../icons/HaruSun';
import {
  hideNextLineForTomorrowCard,
  hideOverviewStageForTomorrowCard,
  tomorrowCardEmphasized,
} from '../../utils/tomorrowCardLayout';
import { REWARD_COPY } from '../../utils/tomorrowPlan';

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
  bottomInset: number;
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
  onEdit: (id: string) => void;
  onAdd: (startMin?: number) => void;
  onOpenDate: () => void;
  tomorrowLabel?: string | null;
  tomorrowHint?: string | null;
  tomorrowSealed?: boolean;
  onTomorrow?: () => void;
};

function TodayDialBoard({
  width,
  height,
  selectedDate,
  items,
  now,
  viewingToday,
  completedCount,
  totalCount,
  bottomInset,
  onComplete,
  onUndo,
  onEdit,
  onAdd,
  onOpenDate,
  tomorrowLabel,
  tomorrowHint,
  tomorrowSealed = false,
  onTomorrow,
}: Props) {
  const { tokens } = useDesignTheme();
  const mode = layoutTodayMode(width, height);
  const dialItems: DialItem[] = useMemo(() => items.map(itemFromSchedule), [items]);
  const nowMin = nowMinutes(now);
  const [focusMin, setFocusMin] = useState(nowMin);
  const [overview, setOverview] = useState(false);
  const [archDragging, setArchDragging] = useState(false);
  const [phoneSelection, setPhoneSelection] = useState<PhoneDialSelection | null>(null);
  const [phoneScrolled, setPhoneScrolled] = useState(false);
  const [deskFocus, setDeskFocus] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const stackRef = useRef<ScrollView>(null);
  const phoneScrollRef = useRef<ScrollView>(null);
  const listTop = useRef(0);
  const didScrollToCurrent = useRef(false);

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
  const emphasizeTomorrow = viewingToday && tomorrowCardEmphasized({
    now,
    items: dialItems,
  });
  const tomorrowCard = viewingToday && tomorrowLabel && onTomorrow ? (
    <TomorrowPrepCard
      title={tomorrowSealed ? tomorrowLabel : REWARD_COPY.tomorrowCard}
      subtitle={tomorrowSealed ? null : (tomorrowHint ?? REWARD_COPY.tomorrowReward(100))}
      emphasized={emphasizeTomorrow && !tomorrowSealed}
      onPress={onTomorrow}
    />
  ) : null;

  useEffect(() => {
    if (focusedItem) setSelectedId(focusedItem.id);
  }, [focusedItem?.id]);

  useEffect(() => {
    setTodayDeskFocusActive(deskFocus);
    return () => setTodayDeskFocusActive(false);
  }, [deskFocus]);

  const header = (
    <View style={[styles.header, mode === 'phone' && styles.headerPhone, mode === 'phone' && phoneScrolled ? styles.headerStuck : null]}>
      {mode === 'phone' ? (
        <View style={styles.phoneHeaderTop}>
          <Pressable onPress={onOpenDate} accessibilityRole="button" accessibilityLabel="날짜 고르기" style={styles.dateHit}>
            <Text style={[styles.todayWord, { color: tokens.text.primary }]} numberOfLines={1}>{viewingToday ? '오늘' : '일정'}</Text>
          </Pressable>
          <View style={styles.headerActions}>
            {phoneSelection ? (
              <Pressable
                onPress={() => setPhoneSelection(null)}
                accessibilityRole="button"
                accessibilityLabel="지금으로"
                style={[styles.toggle, styles.nowReturn]}
              >
                <HaruSun mood="happy" size={16} />
                <Text style={[styles.toggleText, { color: tokens.text.primary }]}>지금으로</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => onAdd()}
              accessibilityRole="button"
              accessibilityLabel="일정 추가"
              style={[styles.toggle, styles.phonePill, { borderColor: tokens.border.subtle }]}
            >
              <Text style={[styles.toggleText, { color: tokens.text.primary }]}>+ 일정</Text>
            </Pressable>
          </View>
        </View>
      ) : (
      <Pressable onPress={onOpenDate} accessibilityRole="button" accessibilityLabel="날짜 고르기" style={styles.dateHit}>
        <Text style={[styles.todayWord, { color: tokens.text.primary }]} numberOfLines={1}>{viewingToday ? '오늘' : '일정'}</Text>
        <Text style={[styles.dateMeta, { color: tokens.text.secondary }]} numberOfLines={1}>{dateHeaderLabel(selectedDate)}</Text>
        {totalCount > 0 ? (
          <Text style={[styles.count, { color: tokens.text.secondary }]}>{completionCountLabel(completedCount, totalCount)}</Text>
        ) : null}
      </Pressable>
      )}
      {mode === 'phone' ? (
        <Pressable onPress={onOpenDate} accessibilityRole="button" accessibilityLabel="날짜 고르기" style={styles.phoneHeaderMeta}>
          <Text style={[styles.dateMeta, { color: tokens.text.secondary }]} numberOfLines={1}>{dateHeaderLabel(selectedDate)}</Text>
          {totalCount > 0 ? (
            <Text style={[styles.count, { color: tokens.text.secondary }]} numberOfLines={1}>{completionCountLabel(completedCount, totalCount)}</Text>
          ) : null}
        </Pressable>
      ) : (
      <View style={styles.headerActions}>
        <Pressable
          onPress={() => setDeskFocus(true)}
          accessibilityRole="button"
          accessibilityLabel="집중 시계"
          style={[styles.toggle, { borderColor: tokens.border.subtle }]}
        >
          <Text style={[styles.toggleText, { color: tokens.text.primary }]}>집중 시계</Text>
        </Pressable>
      </View>
      )}
    </View>
  );

  const allDone = dialItems.length > 0 && dialItems.every(item => item.status === 'completed');
  const stage = (compact = false, slim = false, card = false) => {
    if (slim && hideOverviewStageForTomorrowCard({
      emphasized: emphasizeTomorrow,
      allDone,
      width,
      height: height + bottomInset,
    })) return null;
    return (
    <TodayFocusStage
      slot={slot}
      kind={kind}
      nowMin={nowMin}
      nextItem={nextItem}
      viewingToday={viewingToday}
      compact={compact}
      slim={slim}
      done={allDone}
      card={card}
      hideNext={slim && hideNextLineForTomorrowCard({
        emphasized: emphasizeTomorrow,
        view: 'overview',
        width,
        height: height + bottomInset,
      })}
      doneCount={completedCount}
      onComplete={() => focusedItem && onComplete(focusedItem.id)}
      onUndo={() => focusedItem && onUndo(focusedItem.id)}
      onEdit={() => focusedItem && onEdit(focusedItem.id)}
      onFill={() => onAdd(slot.startMin)}
    />
    );
  };

  const phoneCenter = () => {
    const nowSlot = slotAtMinute(dialItems, nowMin);
    const allDone = dialItems.length > 0 && dialItems.every(item => item.status === 'completed');
    const empty = nowSlot.kind === 'empty' ? emptySlotFocusModel(nowSlot) : null;
    const title = current ? `지금 ${current.name}` : allDone ? '오늘 다 했어요' : (empty?.title ?? '빈 시간');
    const detail = current
      ? remainingCopy(current.endMin, nowMin)
      : allDone
        ? ''
        : (empty?.detail ?? '');
    return (
      <View style={styles.phoneCenter}>
        <Text
          style={[styles.phoneCenterTitle, { color: tokens.text.primary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          ellipsizeMode="clip"
          minimumFontScale={PHONE_CENTER_TITLE_MIN / PHONE_CENTER_TITLE_SIZE}
        >
          {title}
        </Text>
        {detail ? (
          <Text style={[styles.phoneCenterRemain, { color: tokens.text.primary }]}>{detail}</Text>
        ) : null}
        {current && current.status !== 'completed' ? (
          <Pressable
            onPress={() => onComplete(current.id)}
            accessibilityRole="button"
            accessibilityLabel="완료했어요"
            style={[styles.phoneCenterCta, { backgroundColor: tokens.action.primary }]}
          >
            <Text style={[styles.phoneCenterCtaText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
          </Pressable>
        ) : (empty && !allDone) || (allDone && gapFillSlots(dialItems).length > 0) ? (
          <Pressable
            onPress={() => onAdd(nowSlot.kind === 'empty' ? nowSlot.startMin : (gapFillSlots(dialItems)[0]?.startMin ?? nowMin))}
            accessibilityRole="button"
            accessibilityLabel="채우기"
            style={[styles.phoneCenterCta, { backgroundColor: tokens.action.primary }]}
          >
            <Text style={[styles.phoneCenterCtaText, { color: tokens.action.onPrimary }]}>+ 채우기</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  if (deskFocus && mode !== 'phone') {
    const screenH = height + bottomInset;
    const diameter = tabletDialRenderDiameter('focus', width, screenH);
    const type = tabletClockType(diameter);
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        <DeskFocusClock
          size={diameter}
          diameter={diameter}
          screenHeight={screenH}
          dateLabel={dateHeaderLabel(selectedDate)}
          countLabel={totalCount > 0 ? completionCountLabel(completedCount, totalCount) : null}
          type={type}
          items={dialItems}
          nowMin={nowMin}
          viewingToday={viewingToday}
          onComplete={() => current && onComplete(current.id)}
          onBack={() => setDeskFocus(false)}
        />
      </View>
    );
  }

  if (mode === 'phone') {
    const currentItem = viewingToday
      ? dialItems.find(item => nowMin >= item.startMin && nowMin < item.endMin && item.status !== 'completed')
      : undefined;
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        {header}
        <ScrollView
          ref={phoneScrollRef}
          style={styles.phoneScroll}
          contentContainerStyle={{ paddingBottom: bottomInset + 16 }}
          showsVerticalScrollIndicator={false}
          onScroll={(event) => setPhoneScrolled(event.nativeEvent.contentOffset.y > 0)}
          scrollEventThrottle={16}
        >
          <PhoneDayDial
            width={width}
            items={dialItems}
            nowMin={nowMin}
            viewingToday={viewingToday}
            selection={phoneSelection}
            onSelectItem={(id) => {
              const item = dialItems.find(row => row.id === id);
              if (item && currentItem?.id === id) setPhoneSelection(null);
              else setPhoneSelection({ kind: 'item', id });
              setSelectedId(id);
            }}
            onSelectGap={(startMin, endMin) => setPhoneSelection({ kind: 'gap', startMin, endMin })}
            onSelectSleep={() => setPhoneSelection({ kind: 'sleep' })}
            onComplete={() => currentItem && onComplete(currentItem.id)}
            onEdit={() => {
              if (phoneSelection?.kind === 'item') onEdit(phoneSelection.id);
            }}
            onFill={(startMin) => onAdd(startMin)}
          />
          <PhoneFocusList
            width={width}
            items={dialItems}
            nowMin={nowMin}
            viewingToday={viewingToday}
            selection={phoneSelection}
            onSelectItem={(id) => {
              const item = dialItems.find(row => row.id === id);
              if (item && currentItem?.id === id) setPhoneSelection(null);
              else setPhoneSelection({ kind: 'item', id });
              setSelectedId(id);
            }}
            onSelectGap={(startMin, endMin) => setPhoneSelection({ kind: 'gap', startMin, endMin })}
            onToggle={(id) => {
              const found = dialItems.find(item => item.id === id);
              if (!found) return;
              if (found.status === 'completed') onUndo(id);
              else onComplete(id);
            }}
            onFill={(startMin) => onAdd(startMin)}
          />
          {tomorrowCard}
        </ScrollView>
      </View>
    );
  }

  if (mode === 'tabletSplit') {
    const diameter = tabletDialRenderDiameter('split', width, height + bottomInset);
    const clockColW = tabletSplitClockWidth(width, diameter);
    const type = tabletClockType(diameter);
    return (
      <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
        {header}
        <View style={[styles.split, { paddingBottom: bottomInset + 16 }]}>
          <View style={[styles.clockCol, styles.clockColCentered, { width: clockColW }]}>
            <DayClockOverview
              size={diameter}
              heroDiameter={diameter}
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
                <View style={[styles.splitCenter, { gap: 8 * type.scale }]}>
                  <Text
                    style={[styles.splitNow, { color: tokens.text.primary, fontSize: type.title, lineHeight: type.title + 8 }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {current ? `지금 ${current.name}` : '빈 시간'}
                  </Text>
                  {current ? (
                    <Text style={[styles.splitRemain, { color: tokens.text.primary, fontSize: type.remaining, lineHeight: type.remaining + 6 }]}>
                      {`${Math.max(0, current.endMin - nowMin)}분 남음`}
                    </Text>
                  ) : null}
                  {current && current.status !== 'completed' ? (
                    <Pressable
                      onPress={() => onComplete(current.id)}
                      accessibilityRole="button"
                      accessibilityLabel="완료했어요"
                      style={[styles.splitCta, { backgroundColor: tokens.action.primary, minHeight: type.buttonHeight, borderRadius: type.buttonHeight / 2 }]}
                    >
                      <Text style={[styles.splitCtaText, { color: tokens.action.onPrimary, fontSize: type.buttonFont }]}>완료했어요</Text>
                    </Pressable>
                  ) : null}
                </View>
              )}
            />
          </View>
          <View style={[styles.rule, { backgroundColor: tokens.border.subtle }]} />
          <View style={{ width: width - clockColW, paddingLeft: 0 }}>
            {tomorrowCard}
            <TodayTimelinePanel
              scrollToCurrentOnMount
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

  const portrait = mode === 'tabletStack';
  const clock = portrait || overview ? (() => {
    const clockSize = portrait
      ? tabletDialRenderDiameter('portrait', width, height + bottomInset)
      : overviewClockSize('phone', width, height + bottomInset);
    const portraitType = portrait ? tabletClockType(clockSize) : null;
    return (
      <>
          <DayClockOverview
            size={clockSize}
            fitWidth={portrait ? undefined : width}
            heroDiameter={portrait ? clockSize : undefined}
            items={dialItems}
            nowMin={nowMin}
            focusId={focusedItem?.id ?? current?.id}
            viewingToday={viewingToday}
            onPressItem={(id) => {
              const found = dialItems.find(item => item.id === id);
              if (found) setFocusMin((found.startMin + found.endMin) / 2);
            }}
            center={mode === 'tabletStack' ? (
              <View style={styles.splitCenter}>
                <Text
                  style={[
                    styles.splitNow,
                    { color: tokens.text.primary },
                    portraitType ? { fontSize: portraitType.title, lineHeight: portraitType.title + 8 } : null,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {current ? `지금 ${current.name}` : (focusedItem?.name ?? '빈 시간')}
                </Text>
                {mode === 'tabletStack' && current ? (
                  <Text style={[styles.splitRemain, { color: tokens.text.primary, fontSize: portraitType?.remaining ?? 16, lineHeight: (portraitType?.remaining ?? 16) + 6 }]}>
                    {`${Math.max(0, current.endMin - nowMin)}분 남음`}
                  </Text>
                ) : null}
                {mode === 'tabletStack' && current && current.status !== 'completed' ? (
                  <Pressable
                    onPress={() => onComplete(current.id)}
                    accessibilityRole="button"
                    accessibilityLabel="완료했어요"
                    style={[styles.splitCta, { backgroundColor: tokens.action.primary, minHeight: portraitType?.buttonHeight ?? 44 }]}
                  >
                    <Text style={[styles.splitCtaText, { color: tokens.action.onPrimary, fontSize: portraitType?.buttonFont ?? 15 }]}>완료했어요</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : phoneCenter()}
          />
          {mode === 'tabletStack' ? null : stage(true, true)}
          {tomorrowCard ? <View style={styles.tomorrowWrap}>{tomorrowCard}</View> : null}
          {mode === 'tabletStack' ? (
            <View style={styles.portraitList}>
            <TodayTimelinePanel
              fill
              scrollToCurrentOnMount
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
          ) : null}
      </>
    );
  })() : null;

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg.canvas }]} testID="today-dial-board">
      {header}
      {portrait ? (
        <View style={[styles.portraitBody, { paddingBottom: bottomInset }]}>{clock}</View>
      ) : null}
      {mode === 'tabletStack' ? null : (
        null
      )}
      {overview && !portrait ? (
        <ScrollView
          ref={stackRef}
          style={styles.phoneScroll}
          contentContainerStyle={[
            styles.stack,
            emphasizeTomorrow && Math.max(width, height + bottomInset) < 700 ? styles.stackTight : null,
            { paddingTop: emphasizeTomorrow && Math.max(width, height + bottomInset) < 700 ? 4 : 8, paddingBottom: phoneOverviewScrollBottomInset(bottomInset) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {clock}
        </ScrollView>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  hidden: {
    display: 'none',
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
  headerPhone: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 2,
    paddingTop: 2,
    paddingBottom: 4,
  },
  headerStuck: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#D5DADD',
  },
  phoneHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  phoneHeaderMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 20,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  phonePill: {
    height: 44,
  },
  nowReturn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    borderWidth: 1.5,
    borderColor: '#0F1419',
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
    flexShrink: 0,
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
  clockColCentered: {
    paddingTop: 40,
    paddingBottom: 12,
    justifyContent: 'center',
  },
  portraitBody: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 32,
  },
  phoneScroll: {
    flex: 1,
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
  phoneCenter: {
    width: PHONE_CENTER_STACK_WIDTH + 24,
    minHeight: PHONE_CENTER_STACK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  phoneCenterTitle: {
    fontSize: PHONE_CENTER_TITLE_SIZE,
    lineHeight: 26,
    fontWeight: '700',
    textAlign: 'center',
  },
  phoneCenterRemain: {
    marginTop: 0,
    marginBottom: 8,
    fontSize: PHONE_CENTER_REMAINING_SIZE,
    lineHeight: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  phoneCenterCta: {
    minHeight: PHONE_CENTER_BUTTON_HEIGHT,
    minWidth: PHONE_CENTER_BUTTON_MIN_WIDTH,
    borderRadius: PHONE_CENTER_BUTTON_HEIGHT / 2,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneCenterCtaText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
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
  zoomStack: {
    alignItems: 'stretch',
    paddingTop: 4,
    gap: 12,
  },
  tomorrowWrap: {
    alignSelf: 'stretch',
    width: '100%',
  },
  stackTight: {
    gap: 8,
    paddingTop: 4,
  },
  portraitList: {
    alignSelf: 'stretch',
    flex: 1,
    width: '100%',
  },
});

const MemoTodayDialBoard = memo(TodayDialBoard);

export default function TodayDialBoardExport(props: Props) {
  return <MemoTodayDialBoard {...props} />;
}
