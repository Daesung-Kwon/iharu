import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActivityIcon from '../ActivityIcon';
import ProgressFill from '../ProgressFill';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  countdownCopy,
  emptySlotFocusModel,
  formatRangeLabel,
  remainingCopy,
  type DaySlot,
  type DialItem,
  type FocusKind,
} from '../../utils/todayDial';

type Props = {
  slot: DaySlot;
  kind: FocusKind;
  nowMin: number;
  nextItem: DialItem | null;
  viewingToday: boolean;
  compact?: boolean;
  slim?: boolean;
  done?: boolean;
  card?: boolean;
  hideNext?: boolean;
  doneCount?: number;
  onComplete: () => void;
  onUndo: () => void;
  onEdit: () => void;
  onFill: () => void;
};

function TodayFocusStage({
  slot,
  kind,
  nowMin,
  nextItem,
  viewingToday,
  compact = false,
  slim = false,
  done = false,
  card = false,
  hideNext = false,
  doneCount = 0,
  onComplete,
  onUndo,
  onEdit,
  onFill,
}: Props) {
  const { tokens } = useDesignTheme();
  const item = slot.kind === 'item' ? slot.item : null;
  const completed = item?.status === 'completed';
  const tile = item ? (categoryTileColor(item.category, tokens) ?? categoryColor(item.category).tile) : tokens.bg.surface;
  const ink = item ? categoryColor(item.category).ink : tokens.text.primary;

  const statusLabel = kind === 'now'
    ? '지금 하는 일'
    : kind === 'future'
      ? '예정된 일정'
      : kind === 'past'
        ? (completed ? '완료한 일정' : '지난 일정')
        : '비어 있는 시간';

  const emptyCopy = slot.kind === 'empty' ? emptySlotFocusModel(slot) : null;
  const title = item?.name ?? emptyCopy?.title ?? '빈 시간';
  const range = emptyCopy?.range ?? formatRangeLabel(slot.startMin, slot.endMin);
  const detail = kind === 'now' && item
    ? remainingCopy(item.endMin, nowMin)
    : kind === 'future' && item
      ? countdownCopy(item.startMin, nowMin)
      : kind === 'past' && item
        ? (completed ? '완료했어요' : '아직 완료하지 않았어요')
        : (emptyCopy?.detail ?? range);

  const progress = kind === 'now' && item && item.endMin > item.startMin
    ? Math.max(0, Math.min(100, ((nowMin - item.startMin) / (item.endMin - item.startMin)) * 100))
    : 0;

  if (card) {
    const doneTitle = done ? '오늘 다 했어요' : title;
    const doneDetail = done ? `${doneCount}개 일정을 모두 마쳤어요` : detail;
    return (
      <View style={styles.stageCard} testID="today-focus-stage">
        {done ? null : (
          <View style={styles.cardStatus}>
            <View style={[styles.iconTile, { backgroundColor: tile }]}>
              {item ? (
                <ActivityIcon activity={{ emojiKey: item.category ?? 'rest', category: item.category as never }} size={24} flat color={ink} />
              ) : (
                <Text style={[styles.emptyGlyph, { color: tokens.text.secondary }]}>+</Text>
              )}
            </View>
            <Text style={[styles.status, { color: tokens.text.secondary }]}>{kind === 'now' ? '지금 하는 일' : statusLabel}</Text>
            <Text style={[styles.rangeInline, { color: tokens.text.secondary }]}>{range}</Text>
            {item ? (
              <Pressable onPress={onEdit} hitSlop={12} accessibilityRole="button" accessibilityLabel="수정" style={styles.editHit}>
                <Text style={[styles.edit, { color: tokens.text.secondary }]}>수정</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <View style={styles.cardMain}>
          <View style={styles.cardCopy}>
            <Text style={[styles.cardTitle, { color: tokens.text.primary }]}>{doneTitle}</Text>
            <Text style={[styles.cardDetail, { color: done ? tokens.text.secondary : tokens.text.primary }]}>{doneDetail}</Text>
          </View>
          {done ? (
            <Pressable onPress={onFill} accessibilityRole="button" accessibilityLabel="채우기" style={[styles.cardCta, { backgroundColor: tokens.action.primary }]}>
              <Text style={[styles.primaryCtaText, { color: tokens.action.onPrimary }]}>+ 채우기</Text>
            </Pressable>
          ) : kind === 'now' || kind === 'past' ? (
            <Pressable onPress={completed ? onUndo : onComplete} accessibilityRole="button" accessibilityLabel={completed ? '완료 취소' : '완료했어요'} style={[styles.cardCta, { backgroundColor: tokens.action.primary }]}>
              <Text style={[styles.primaryCtaText, { color: tokens.action.onPrimary }]}>{completed ? '완료 취소' : '완료했어요'}</Text>
            </Pressable>
          ) : (
            <Pressable onPress={kind === 'empty' ? onFill : onEdit} accessibilityRole="button" accessibilityLabel={kind === 'empty' ? '이 시간 채우기' : '일정 수정'} style={[styles.cardCta, { backgroundColor: tokens.action.primary }]}>
              <Text style={[styles.primaryCtaText, { color: tokens.action.onPrimary }]}>{kind === 'empty' ? '+ 채우기' : '수정'}</Text>
            </Pressable>
          )}
        </View>
        {kind === 'now' && !done ? (
          <View style={[styles.track, { backgroundColor: tokens.progress.track }]}>
            <ProgressFill percent={progress} style={[styles.fill, { backgroundColor: tokens.progress.fill }]} />
          </View>
        ) : null}
        {nextItem && !done && !hideNext ? (
          <Text style={[styles.next, { color: tokens.text.muted }]}>
            {`다음 ${nextItem.startTime ?? ''} ${nextItem.name}`.replace('  ', ' ')}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.stage, compact && styles.stageCompact, card && styles.stageCard]} testID="today-focus-stage">
      {slim && done ? null : (
      <View style={styles.statusRow}>
        <View style={[styles.iconTile, { backgroundColor: tile }]}>
          {item ? (
            <ActivityIcon activity={{ emojiKey: item.category ?? 'rest', category: item.category as never }} size={24} flat color={ink} />
          ) : (
            <Text style={[styles.emptyGlyph, { color: tokens.text.secondary }]}>+</Text>
          )}
        </View>
        {kind === 'future' ? (
          <View style={[styles.futureBadge, { backgroundColor: tokens.bg.surface }]}>
            <Text style={[styles.status, { color: tokens.text.secondary }]}>{statusLabel}</Text>
          </View>
        ) : (
          <Text style={[styles.status, { color: tokens.text.secondary }]}>{statusLabel}</Text>
        )}
        {slim ? (
          <Text style={[styles.rangeInline, { color: tokens.text.secondary }]}>{range}</Text>
        ) : null}
        {item && kind !== 'future' ? (
          <Pressable
            onPress={onEdit}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="수정"
            style={styles.editHit}
          >
            <Text style={[styles.edit, { color: tokens.text.secondary }]}>수정</Text>
          </Pressable>
        ) : null}
      </View>
      )}

      {slim ? null : (
      <Text
        style={[styles.title, { color: tokens.text.primary }]}
        numberOfLines={2}
        lineBreakStrategyIOS="hangul-word"
      >
        {title}
      </Text>
      )}
      {slim ? null : <Text style={[styles.range, { color: tokens.text.secondary }]}>{range}</Text>}
      {slim ? null : <Text style={[styles.detail, { color: tokens.text.primary }]}>{detail}</Text>}

      {kind === 'now' ? (
        <View style={[styles.track, { backgroundColor: tokens.progress.track }]}>
          <ProgressFill percent={progress} style={[styles.fill, { backgroundColor: tokens.progress.fill }]} />
        </View>
      ) : (
        <View style={styles.trackSpacer} />
      )}

      {nextItem && !done && !hideNext ? (
        <Text style={[styles.next, { color: tokens.text.muted }]}>
          {`다음 ${nextItem.startTime ?? ''} ${nextItem.name}`.replace('  ', ' ')}
        </Text>
      ) : hideNext ? null : (
        <View style={styles.nextSpacer} />
      )}

      {slim ? null : kind === 'future' ? (
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel="일정 수정"
          style={[styles.outlineCta, { borderColor: tokens.border.strong }]}
        >
          <Text style={[styles.outlineCtaText, { color: tokens.text.primary }]}>일정 수정</Text>
        </Pressable>
      ) : kind === 'empty' ? (
        <Pressable
          onPress={onFill}
          accessibilityRole="button"
          accessibilityLabel="이 시간 채우기"
          style={[styles.primaryCta, { backgroundColor: tokens.action.primary }]}
        >
          <Text style={[styles.primaryCtaText, { color: tokens.action.onPrimary }]}>+ 이 시간 채우기</Text>
        </Pressable>
      ) : kind === 'past' && completed ? (
        <Pressable
          onPress={onUndo}
          accessibilityRole="button"
          accessibilityLabel="완료 취소"
          style={[styles.outlineCta, { borderColor: tokens.border.strong }]}
        >
          <Text style={[styles.outlineCtaText, { color: tokens.text.primary }]}>완료 취소</Text>
        </Pressable>
      ) : viewingToday || kind === 'now' || kind === 'past' ? (
        <Pressable
          onPress={onComplete}
          accessibilityRole="button"
          accessibilityLabel="완료했어요"
          style={[styles.primaryCta, { backgroundColor: tokens.action.primary }]}
        >
          <Text style={[styles.primaryCtaText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    backgroundColor: '#FFFFFF',
  },
  stageCompact: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    justifyContent: 'flex-start',
    paddingTop: 4,
    paddingBottom: 8,
    width: '100%',
    alignSelf: 'stretch',
  },
  stageCard: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    justifyContent: 'flex-start',
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 16,
    backgroundColor: '#F7F9F9',
    width: undefined,
    alignSelf: 'stretch',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: MIN_TOUCH_TARGET,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGlyph: {
    fontSize: 20,
    fontWeight: '600',
  },
  futureBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  status: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    flexShrink: 1,
  },
  editHit: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  edit: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  title: {
    marginTop: 8,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
  },
  range: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  rangeInline: {
    marginLeft: 'auto',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  detail: {
    marginTop: 16,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    marginTop: 12,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  trackSpacer: {
    marginTop: 12,
    height: 8,
  },
  primaryCta: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    alignSelf: 'flex-start',
    minWidth: 160,
  },
  primaryCtaText: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '600',
  },
  outlineCta: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    alignSelf: 'flex-start',
    minWidth: 160,
    backgroundColor: '#FFFFFF',
  },
  outlineCtaText: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '600',
  },
  next: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
  },
  nextSpacer: {
    marginTop: 8,
    height: 20,
  },
  cardStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: MIN_TOUCH_TARGET,
  },
  cardMain: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardCopy: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
  },
  cardDetail: {
    marginTop: 4,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cardCta: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default memo(TodayFocusStage);
