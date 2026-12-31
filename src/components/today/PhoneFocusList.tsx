import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActivityIcon from '../ActivityIcon';
import { UiIcon } from '../icons/UiIcon';
import { categoryBarColor, categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { formatRangeLabel, type DialItem } from '../../utils/todayDial';
import { phoneCategoryKey, phoneDialMetrics, phoneFocusRows, phoneGapLabel } from '../../utils/phoneTodayV3';
import type { PhoneDialSelection } from './PhoneDayDial';

type Props = {
  width: number;
  items: DialItem[];
  nowMin: number;
  viewingToday: boolean;
  selection: PhoneDialSelection | null;
  onSelectItem: (id: string) => void;
  onSelectGap: (startMin: number, endMin: number) => void;
  onToggle: (id: string) => void;
  onFill: (startMin: number) => void;
  onCurrentLayout?: (y: number) => void;
};

export default function PhoneFocusList({
  width,
  items,
  nowMin,
  viewingToday,
  selection,
  onSelectItem,
  onSelectGap,
  onToggle,
  onFill,
  onCurrentLayout,
}: Props) {
  const { tokens } = useDesignTheme();
  const metrics = phoneDialMetrics(width);
  const [completedOpen, setCompletedOpen] = useState(false);
  useEffect(() => {
    setCompletedOpen(false);
  }, [selection]);
  const rows = useMemo(() => phoneFocusRows(items, nowMin, viewingToday), [items, nowMin, viewingToday]);
  const selectedIndex = selection?.kind === 'item'
    ? rows.findIndex(row => row.type === 'item' && row.item.id === selection.id)
    : selection?.kind === 'gap'
      ? rows.findIndex(row => row.type === 'gap' && row.startMin === selection.startMin && row.endMin === selection.endMin)
      : -1;
  const currentIndex = rows.findIndex(row => row.current);
  const focusIndex = selectedIndex >= 0 ? selectedIndex : currentIndex;
  const folded = !selection && focusIndex > 0 ? rows.slice(0, focusIndex) : [];
  const completedBefore = folded.filter(row => row.type === 'item' && row.item.status === 'completed');
  const visible = selection
    ? rows.slice(Math.max(0, focusIndex))
    : completedOpen || focusIndex <= 0 ? rows : rows.slice(focusIndex);

  return (
    <View style={styles.panel} testID="today-phone-focus-list">
      <Text style={[styles.heading, { color: tokens.text.primary }]}>오늘 일정</Text>
      {folded.length > 0 && !completedOpen ? (
        <Pressable
          onPress={() => setCompletedOpen(open => !open)}
          accessibilityRole="button"
          accessibilityLabel={`완료 ${completedBefore.length}개`}
          style={styles.collapse}
        >
          <View style={styles.collapseCheck}><Text style={styles.collapseCheckMark}>✓</Text></View>
          <Text style={styles.collapseText}>{`완료 ${completedBefore.length}개`}</Text>
          <View style={{ transform: [{ rotate: completedOpen ? '-90deg' : '90deg' }] }}>
            <UiIcon name="chevron-right" size={14} color="#536471" />
          </View>
        </Pressable>
      ) : null}
      {visible.map(row => {
        if (row.type === 'gap') {
          const selected = selection?.kind === 'gap' && selection.startMin === row.startMin && selection.endMin === row.endMin;
          const current = row.current && !selection;
          return (
            <Pressable
              key={`gap-${row.startMin}`}
              onPress={() => onSelectGap(row.startMin, row.endMin)}
              onLongPress={() => onFill(row.startMin)}
              accessibilityRole="button"
              accessibilityLabel={phoneGapLabel(row.startMin, row.endMin)}
              style={[
                styles.gap,
                {
                  minHeight: 44,
                  borderColor: selected ? '#0F1419' : current ? '#536471' : '#D5DADD',
                  borderWidth: selected ? 2 : 1,
                },
              ]}
            >
              <Text style={styles.gapText}>{phoneGapLabel(row.startMin, row.endMin)}</Text>
              {row.current ? (
                <View style={styles.nowBadge}><Text style={styles.nowBadgeText}>지금</Text></View>
              ) : null}
              {selected ? (
                <View style={styles.selBadge}><Text style={styles.selBadgeText}>선택됨</Text></View>
              ) : null}
            </Pressable>
          );
        }
        const item = row.item;
        const selected = selection?.kind === 'item' && selection.id === item.id;
        const current = row.current && !selection;
        const future = viewingToday && item.startMin > nowMin && item.status !== 'completed';
        const tone = phoneCategoryKey(item.category);
        const tile = categoryTileColor(tone, tokens) ?? categoryColor(tone).tile;
        return (
            <Pressable
            key={item.id}
            onPress={() => onSelectItem(item.id)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${formatRangeLabel(item.startMin, item.endMin)}`}
            style={[
              styles.row,
              {
                height: metrics.rowHeight,
                minHeight: metrics.rowHeight,
                marginTop: metrics.rowGap,
                borderColor: selected || current ? '#0F1419' : '#E6EBED',
                borderWidth: selected || current ? 2 : 1,
              },
            ]}
          >
            <View style={[styles.bar, { backgroundColor: categoryBarColor(tone) }]} />
            <Pressable
              onPress={() => {
                if (future) return;
                onToggle(item.id);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.status === 'completed', disabled: future }}
              style={[
                styles.check,
                item.status === 'completed'
                  ? { backgroundColor: '#0F1419', borderColor: '#0F1419' }
                  : { borderColor: future ? '#CFD9DE' : '#868E96', opacity: future ? 0.8 : 1 },
              ]}
            >
              {item.status === 'completed' ? <Text style={styles.checkMark}>✓</Text> : null}
            </Pressable>
            <View style={[styles.tile, { backgroundColor: tile }]}>
              <ActivityIcon activity={{ emojiKey: item.category ?? 'rest', category: tone as never }} size={20} flat color={categoryColor(tone).ink} />
            </View>
            <View style={styles.copy}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { color: item.status === 'completed' ? '#667582' : '#0F1419' }]} numberOfLines={1}>{item.name}</Text>
                {current ? <View style={styles.live}><Text style={styles.liveText}>진행 중</Text></View> : null}
                {selected && !current ? <View style={styles.selBadge}><Text style={styles.selBadgeText}>선택됨</Text></View> : null}
              </View>
              <Text style={styles.time}>{formatRangeLabel(item.startMin, item.endMin)}</Text>
            </View>
            <UiIcon name="chevron-right" size={18} color="#868E96" />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 16, paddingTop: 0 },
  heading: { fontSize: 20, lineHeight: 22, fontWeight: '700', marginBottom: 2 },
  collapse: { height: 22, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, marginBottom: 6 },
  collapseCheck: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#0F1419', alignItems: 'center', justifyContent: 'center' },
  collapseCheckMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', lineHeight: 14 },
  collapseText: { color: '#536471', fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 12, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  tile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  copy: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 16, lineHeight: 22, fontWeight: '700', flexShrink: 1 },
  time: { marginTop: 2, color: '#536471', fontSize: 13, lineHeight: 18 },
  live: { backgroundColor: '#0F1419', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  liveText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  gap: { marginTop: 8, borderRadius: 16, borderStyle: 'dashed', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  gapText: { flex: 1, color: '#536471', fontSize: 14, fontWeight: '600' },
  nowBadge: { backgroundColor: '#0F1419', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  nowBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  selBadge: { borderWidth: 1, borderColor: '#0F1419', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: '#FFFFFF' },
  selBadgeText: { color: '#0F1419', fontSize: 12, fontWeight: '700' },
});
