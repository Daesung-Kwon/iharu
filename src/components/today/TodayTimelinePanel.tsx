import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ActivityIcon from '../ActivityIcon';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  formatClock,
  formatRangeLabel,
  timelineCompletedBeforeCurrent,
  timelineCurrentItemId,
  timelineGapFillSlots,
  timelineRowsFromCurrent,
  timelineScrollOffsetForCurrent,
  type DialItem,
} from '../../utils/todayDial';

type Props = {
  items: DialItem[];
  nowMin: number;
  selectedId: string | null;
  viewingToday: boolean;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onAdd: () => void;
  onFill: (startMin: number) => void;
  fill?: boolean;
  scrollToCurrentOnMount?: boolean;
};

export default function TodayTimelinePanel({
  items,
  nowMin,
  selectedId,
  viewingToday,
  onSelect,
  onToggle,
  onAdd,
  onFill,
  fill = true,
  scrollToCurrentOnMount = false,
}: Props) {
  const { tokens } = useDesignTheme();
  const [completedOpen, setCompletedOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const rowY = useRef<Record<string, number>>({});
  const gaps = timelineGapFillSlots(items);
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin);

  const currentId = timelineCurrentItemId(sorted, nowMin, viewingToday);

  const scrollCurrentToTop = () => {
    if (!scrollToCurrentOnMount || !currentId) return;
    if (completedBefore.length > 0 && !completedOpen) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    const y = rowY.current[currentId];
    if (y == null) return;
    scrollRef.current?.scrollTo({ y: timelineScrollOffsetForCurrent(y), animated: false });
  };

  useEffect(() => {
    if (!scrollToCurrentOnMount) return;
    if (completedOpen) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    scrollCurrentToTop();
  }, [scrollToCurrentOnMount, currentId, completedOpen]);

  useEffect(() => {
    if (scrollToCurrentOnMount) return;
    if (!selectedId) return;
    const y = rowY.current[selectedId];
    if (y == null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
  }, [selectedId, scrollToCurrentOnMount]);

  const rows: Array<{ type: 'item'; item: DialItem } | { type: 'gap'; startMin: number; endMin: number }> = [];
  let cursor = 0;
  for (const item of sorted) {
    const gap = gaps.find(g => g.startMin === cursor && g.endMin === item.startMin);
    if (gap) rows.push({ type: 'gap', startMin: gap.startMin, endMin: gap.endMin });
    rows.push({ type: 'item', item });
    cursor = item.endMin;
  }
  const tail = gaps.find(g => g.startMin === cursor);
  if (tail) rows.push({ type: 'gap', startMin: tail.startMin, endMin: tail.endMin });
  const currentIndex = currentId
    ? rows.findIndex(row => row.type === 'item' && row.item.id === currentId)
    : -1;
  const completedBefore = timelineCompletedBeforeCurrent(sorted, nowMin, viewingToday);
  const collapsedRows = scrollToCurrentOnMount ? timelineRowsFromCurrent(rows, currentIndex) : rows;
  const visibleRows = scrollToCurrentOnMount && completedOpen
    ? rows
    : collapsedRows;

  return (
    <View style={[styles.panel, !fill && styles.panelStacked]} testID="today-timeline-panel">
      <View style={styles.header}>
        <Text style={[styles.heading, { color: tokens.text.primary }]}>오늘 일정</Text>
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="일정 추가"
          style={styles.addHit}
        >
          <Text style={[styles.add, { color: tokens.text.primary }]}>+ 일정 추가</Text>
        </Pressable>
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, scrollToCurrentOnMount ? styles.listInset : null]}
        onContentSizeChange={scrollCurrentToTop}
      >
        {scrollToCurrentOnMount && completedBefore.length > 0 ? (
          <Pressable
            onPress={() => setCompletedOpen(open => !open)}
            accessibilityRole="button"
            accessibilityLabel={`완료 ${completedBefore.length}개`}
            style={[styles.gap, { borderColor: tokens.border.subtle }]}
          >
            <Text style={[styles.gapText, { color: tokens.text.secondary }]}>
              {completedOpen ? `완료 ${completedBefore.length}개 접기` : `완료 ${completedBefore.length}개`}
            </Text>
          </Pressable>
        ) : null}
        {visibleRows.map((row) => {
          if (row.type === 'gap') {
            return (
              <Pressable
                key={`gap-${row.startMin}`}
                onPress={() => onFill(row.startMin)}
                accessibilityRole="button"
                accessibilityLabel={`${formatClock(row.startMin)}부터 ${formatClock(row.endMin)}까지 빈 시간 채우기`}
                style={[styles.gap, { borderColor: tokens.border.subtle }]}
              >
                <Text style={[styles.gapText, { color: tokens.text.secondary }]}>
                  {`${formatRangeLabel(row.startMin, row.endMin)}  + 빈 시간 채우기`}
                </Text>
              </Pressable>
            );
          }
          const item = row.item;
          const current = viewingToday && nowMin >= item.startMin && nowMin < item.endMin && item.status !== 'completed';
          const selected = item.id === selectedId || current;
          const tile = categoryTileColor(item.category, tokens) ?? categoryColor(item.category).tile;
          const ink = categoryColor(item.category).ink;
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelect(item.id)}
              onLayout={(e) => {
                rowY.current[item.id] = e.nativeEvent.layout.y;
                if (scrollToCurrentOnMount && current && !completedOpen) {
                  const y = completedBefore.length > 0 ? 0 : timelineScrollOffsetForCurrent(e.nativeEvent.layout.y);
                  scrollRef.current?.scrollTo({ y, animated: false });
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${formatRangeLabel(item.startMin, item.endMin)}`}
              style={[
                styles.row,
                {
                  borderColor: selected ? tokens.text.primary : tokens.border.subtle,
                  borderWidth: selected ? 2 : 1,
                  backgroundColor: tokens.bg.canvas,
                },
              ]}
            >
              <Pressable
                onPress={() => onToggle(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.status === 'completed' }}
                accessibilityLabel={item.status === 'completed' ? '완료 취소' : '완료했어요'}
                style={styles.checkHit}
              >
                <View style={[
                  styles.check,
                  item.status === 'completed'
                    ? { backgroundColor: tokens.text.primary, borderColor: tokens.text.primary }
                    : { borderColor: tokens.border.strong },
                ]}
                >
                  {item.status === 'completed' ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
              </Pressable>
              <View style={[styles.tile, { backgroundColor: tile }]}>
                <ActivityIcon
                  activity={{ emojiKey: item.category ?? 'rest', category: item.category as never }}
                  size={20}
                  flat
                  color={ink}
                />
              </View>
              <View style={styles.copy}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: tokens.text.primary }]} numberOfLines={1}>{item.name}</Text>
                  {current ? (
                    <View style={[styles.live, { backgroundColor: tokens.text.primary }]}>
                      <Text style={styles.liveText}>진행 중</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.time, { color: tokens.text.secondary }]}>
                  {formatRangeLabel(item.startMin, item.endMin)}
                </Text>
              </View>
              <Text style={[styles.chevron, { color: tokens.text.muted }]}>›</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },
  panelStacked: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MIN_TOUCH_TARGET,
    marginBottom: 8,
  },
  heading: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  addHit: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  add: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  list: {
    paddingBottom: 24,
    gap: 8,
  },
  listInset: {
    paddingBottom: 40,
  },
  row: {
    minHeight: 64,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkHit: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    flexShrink: 1,
  },
  live: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  time: {
    marginTop: 4,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    fontSize: 20,
    lineHeight: 24,
  },
  gap: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  gapText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
