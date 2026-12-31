import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { categoryColor } from '../../constants/designTokens';
import {
  SLEEP_SLICE_FILL,
  donutSlicePath,
  formatClock,
  polarPoint,
  remainingCopy,
  type DialItem,
} from '../../utils/todayDial';
import { emptyCenterLines, layoutPhoneDayCallouts, layoutPhoneDayDialMarks, phoneCategoryKey, phoneDialFrame, phoneSleepMapping } from '../../utils/phoneTodayV3';

export type PhoneDialSelection =
  | { kind: 'item'; id: string }
  | { kind: 'gap'; startMin: number; endMin: number }
  | { kind: 'sleep' };

type Props = {
  width: number;
  items: DialItem[];
  nowMin: number;
  viewingToday: boolean;
  selection: PhoneDialSelection | null;
  onSelectItem: (id: string) => void;
  onSelectGap: (startMin: number, endMin: number) => void;
  onSelectSleep: () => void;
  onComplete: () => void;
  onEdit: () => void;
  onFill: (startMin: number) => void;
};

function wavePath(cx: number, cy: number, ri: number, ro: number, angle: number): string {
  const parts: string[] = [];
  for (let i = 0; i <= 64; i += 1) {
    const t = i / 64;
    const r = ri + t * (ro - ri);
    const offset = 2.5 * Math.sin(2 * Math.PI * 2 * t);
    const rad = (angle * Math.PI) / 180;
    const x = cx + r * Math.sin(rad) + offset * Math.cos(rad);
    const y = cy - r * Math.cos(rad) + offset * Math.sin(rad);
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return parts.join(' ');
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

export default function PhoneDayDial({
  width,
  items,
  nowMin,
  viewingToday,
  selection,
  onSelectItem,
  onSelectGap,
  onSelectSleep,
  onComplete,
  onEdit,
  onFill,
}: Props) {
  const { metrics, view, cx, cy, height: dialHeight } = phoneDialFrame(width);
  const mapping = useMemo(() => phoneSleepMapping(), []);
  const sorted = useMemo(() => [...items].sort((a, b) => a.startMin - b.startMin), [items]);
  const marks = useMemo(() => layoutPhoneDayDialMarks(width, sorted), [width, sorted]);

  const gaps = useMemo(() => {
    const out: Array<{ startMin: number; endMin: number }> = [];
    let cursor = 7 * 60;
    for (const item of sorted) {
      if (item.startMin > cursor) out.push({ startMin: cursor, endMin: item.startMin });
      cursor = Math.max(cursor, item.endMin);
    }
    if (cursor < 22 * 60) out.push({ startMin: cursor, endMin: 22 * 60 });
    return out.filter(gap => gap.endMin - gap.startMin >= 10);
  }, [sorted]);

  const currentItem = viewingToday
    ? sorted.find(item => nowMin >= item.startMin && nowMin < item.endMin && item.status !== 'completed')
    : undefined;
  const currentGap = viewingToday ? gaps.find(gap => nowMin >= gap.startMin && nowMin < gap.endMin) : undefined;
  const selectedItem = selection?.kind === 'item' ? sorted.find(item => item.id === selection.id) : undefined;
  const selectedGap = selection?.kind === 'gap' ? selection : null;
  const focusItem = selectedItem ?? (!selection ? currentItem : undefined);
  const focusGap = selectedGap ?? (!selection ? currentGap : null);
  const focusCalloutId = (selection?.kind === 'item' ? selection.id : null) ?? currentItem?.id ?? null;

  const sunAngle = mapping.angle(nowMin);
  const sunR = metrics.ro + 20;
  const sun = polarPoint(cx, cy, sunR, sunAngle);
  const sunBox = { x: sun.x - 13, y: sun.y - 13, w: 26, h: 26 };

  const labels = [7, 12, 18, 22].flatMap(hour => {
    const minute = hour * 60;
    if (mapping.folded && mapping.inSleep(minute) && hour !== 22 && hour !== 7) return [];
    const angle = mapping.angle(minute);
    const radius = hour === 22 || hour === 7 ? metrics.ro + 21 : metrics.ro + 19;
    const point = polarPoint(cx, cy, radius, angle);
    const text = `${hour}시`;
    const box = { x: point.x - 16, y: point.y - 8, w: 32, h: 16 };
    if (overlaps(sunBox, box, 0)) return [];
    return [{ hour, text, x: box.x, y: box.y }];
  });

  const sleepMid = mapping.startMin != null ? (mapping.angle(mapping.startMin) + 22.5) % 360 : 0;
  const moon = polarPoint(cx, cy, (metrics.ri + metrics.ro) / 2, sleepMid);

  const onDialPress = (event: { nativeEvent: { locationX: number; locationY: number } }) => {
    const x = event.nativeEvent.locationX;
    const y = event.nativeEvent.locationY;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < metrics.ri - 8 || dist > metrics.ro + 28) return;
    const theta = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    const tap = mapping.tap(theta);
    if (tap.type === 'sleep') {
      onSelectSleep();
      return;
    }
    const minute = tap.minute;
    const item = sorted.find(row => minute >= row.startMin && minute < row.endMin);
    if (item) {
      onSelectItem(item.id);
      return;
    }
    const gap = gaps.find(row => minute >= row.startMin && minute < row.endMin);
    if (gap) onSelectGap(gap.startMin, gap.endMin);
  };

  const calloutItem = (() => {
    const item = selectedItem ?? currentItem;
    if (!item) return null;
    if (item.endMin - item.startMin > 30) return null;
    return item;
  })();

  return (
    <View style={{ width: view, height: dialHeight, alignSelf: 'center', overflow: 'visible' }} testID="today-phone-dial">
      <Pressable onPress={onDialPress} accessibilityRole="button" accessibilityLabel="하루 시계">
        <Svg width={view} height={dialHeight}>
          <Path
            d={donutSlicePath(cx, cy, metrics.ro, metrics.ri, mapping.angle(22 * 60), mapping.angle(7 * 60))}
            fill={SLEEP_SLICE_FILL}
            onPress={onSelectSleep}
          />
          {gaps.map(gap => {
            const selected = selectedGap?.startMin === gap.startMin && selectedGap.endMin === gap.endMin;
            const current = !selection && currentGap?.startMin === gap.startMin;
            return (
              <Path
                key={`gap-${gap.startMin}`}
                d={donutSlicePath(cx, cy, metrics.ro, metrics.ri, mapping.angle(gap.startMin), mapping.angle(gap.endMin))}
                fill="#F4F6F7"
                stroke={current && !selected ? '#536471' : '#FFFFFF'}
                strokeWidth={current && !selected ? 1 : 1}
                strokeDasharray={current && !selected ? '4 3' : undefined}
              />
            );
          })}
          {sorted.map(item => {
            const fill = categoryColor(phoneCategoryKey(item.category)).tile;
            return (
              <Path
                key={item.id}
                d={donutSlicePath(cx, cy, metrics.ro - 3.5, metrics.ri, mapping.angle(item.startMin), mapping.angle(item.endMin))}
                fill={fill}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
            );
          })}
          {sorted.map(item => (
            <Path
              key={`arc-${item.id}`}
              d={donutSlicePath(cx, cy, metrics.ro, metrics.ro - 3.5, mapping.angle(item.startMin), mapping.angle(item.endMin))}
              fill={categoryColor(phoneCategoryKey(item.category)).ink}
            />
          ))}
          {mapping.folded && mapping.startMin != null && mapping.endMin != null ? (
            <>
              <Path d={wavePath(cx, cy, metrics.ri, metrics.ro, mapping.angle(mapping.startMin))} stroke="#FFFFFF" strokeWidth={4} fill="none" strokeLinecap="round" />
              <Path d={wavePath(cx, cy, metrics.ri, metrics.ro, mapping.angle(mapping.startMin))} stroke="#8B98A5" strokeWidth={1.5} fill="none" strokeLinecap="round" />
              <Path d={wavePath(cx, cy, metrics.ri, metrics.ro, mapping.angle(mapping.endMin))} stroke="#FFFFFF" strokeWidth={4} fill="none" strokeLinecap="round" />
              <Path d={wavePath(cx, cy, metrics.ri, metrics.ro, mapping.angle(mapping.endMin))} stroke="#8B98A5" strokeWidth={1.5} fill="none" strokeLinecap="round" />
            </>
          ) : null}
          <Circle cx={cx} cy={cy} r={metrics.ri - 1} fill="#FFFFFF" />
          {(selectedItem || (!selection && currentItem)) ? (
            <Path
              d={donutSlicePath(
                cx,
                cy,
                metrics.ro + 1.25,
                metrics.ri - 1.25,
                mapping.angle((selectedItem ?? currentItem)!.startMin),
                mapping.angle((selectedItem ?? currentItem)!.endMin),
              )}
              fill="none"
              stroke="#0F1419"
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          ) : null}
          {selectedGap ? (
            <Path
              d={donutSlicePath(
                cx,
                cy,
                metrics.ro - 2,
                metrics.ri + 2,
                mapping.angle(selectedGap.startMin),
                mapping.angle(selectedGap.endMin),
              )}
              fill="none"
              stroke="#0F1419"
              strokeWidth={2.5}
              strokeDasharray="4 3"
              strokeLinejoin="round"
            />
          ) : null}
        </Svg>
      </Pressable>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, width: view, height: dialHeight, overflow: 'visible' }}>
      {mapping.folded ? (
        <View pointerEvents="none" style={[styles.sleep, { left: moon.x - 28, top: moon.y - 22 }]}>
          <Svg width={18} height={18} viewBox="0 0 18 18">
            <Path
              d="M11.4 2.1A7.2 7.2 0 1 0 15.6 13.4 5.7 5.7 0 1 1 11.4 2.1Z"
              fill="#C9A35A"
            />
          </Svg>
          <Text style={styles.sleepText}>{mapping.sleepLabel()}</Text>
        </View>
      ) : null}

      {marks.map(mark => {
        const item = sorted.find(row => row.id === mark.id);
        if (!item) return null;
        if (mark.kind === 'dot') {
          const box = mark.boxes[0];
          return <View key={`dot-${mark.id}`} pointerEvents="none" style={[styles.dot, { left: box.x, top: box.y, backgroundColor: categoryColor(phoneCategoryKey(item.category)).ink }]} />;
        }
        if (mark.boxes.length === 0) return null;
        const labelBox = mark.lines.length > 0 && !mark.callout ? mark.boxes[mark.boxes.length - 1] : null;
        const glyphBox = mark.iconSize > 0 || mark.checkSize > 0 ? mark.boxes[0] : null;
        return (
          <View key={`mark-${mark.id}`} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: view, height: dialHeight }}>
            {glyphBox && mark.checkSize > 0 ? (
              <View style={[styles.check, { position: 'absolute', left: glyphBox.x, top: glyphBox.y, width: mark.checkSize, height: mark.checkSize, borderRadius: mark.checkSize / 2 }]}>
                <Text style={styles.checkText}>✓</Text>
              </View>
            ) : null}
            {glyphBox && mark.iconSize > 0 ? (
              <View style={{ position: 'absolute', left: glyphBox.x, top: glyphBox.y }}>
                <ActivityIcon activity={{ emojiKey: item.category ?? 'rest', category: phoneCategoryKey(item.category) as never }} size={mark.iconSize} flat exact color={categoryColor(phoneCategoryKey(item.category)).ink} />
              </View>
            ) : null}
            {labelBox ? (
              <View style={{ position: 'absolute', left: labelBox.x, top: labelBox.y, width: labelBox.w }}>
                {mark.lines.map(line => (
                  <Text key={line} style={[styles.sliceName, { fontSize: mark.fontSize, lineHeight: mark.fontSize + 3 }]}>{line}</Text>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      {layoutPhoneDayCallouts(width, sorted, nowMin, focusCalloutId).map(callout => {
        const item = sorted.find(row => row.id === callout.id);
        const color = categoryColor(phoneCategoryKey(item?.category)).ink;
        return (
          <View key={`callout-${callout.id}`} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: view, height: dialHeight, overflow: 'visible' }}>
            <Svg width={width} height={dialHeight} style={{ position: 'absolute', left: -(width - view) / 2, top: 0, overflow: 'visible' }}>
              <Path
                d={`M ${callout.leader.x1 + (width - view) / 2} ${callout.leader.y1} L ${callout.leader.x2 + (width - view) / 2} ${callout.leader.y2}`}
                stroke={color}
                strokeWidth={1}
              />
            </Svg>
            <View style={[styles.callout, { left: callout.box.x, top: callout.box.y, width: callout.box.w, borderColor: color }]}>
              {callout.lines.map(line => <Text key={line} style={styles.calloutText}>{line}</Text>)}
            </View>
          </View>
        );
      })}

      {labels.map(label => (
        <Text key={label.hour} pointerEvents="none" style={[styles.hour, { left: label.x, top: label.y }]}>{label.text}</Text>
      ))}

      {viewingToday ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: sun.x - 13, top: sun.y - 13 }}>
          <HaruSun mood="happy" size={26} />
        </View>
      ) : null}

      <View style={[styles.center, { left: cx - 78, top: cy - 62, width: 156 }]}>
        {selection?.kind === 'sleep' ? (
          <>
            <Text style={styles.centerTitle}>잠</Text>
            <Text style={styles.centerSub}>{mapping.sleepLabel()}</Text>
          </>
        ) : focusItem ? (
          <>
            <Text style={styles.centerTitle}>{focusItem.id === currentItem?.id && !selection ? `지금 ${focusItem.name}` : focusItem.name}</Text>
            {focusItem.id === currentItem?.id && (!selection || selection.kind === 'item' && selection.id === currentItem.id) ? (
              <Text style={styles.centerSub}>{remainingCopy(focusItem.endMin, nowMin)}</Text>
            ) : (
              <>
                <Text style={styles.centerSub}>{`${formatClock(focusItem.startMin)} ~ ${formatClock(focusItem.endMin)}`}</Text>
                <Text style={styles.future}>예정된 활동</Text>
              </>
            )}
            {focusItem.status !== 'completed' && currentItem?.id === focusItem.id ? (
              <Pressable onPress={onComplete} accessibilityRole="button" accessibilityLabel="완료했어요" style={styles.cta}>
                <Text style={styles.ctaText}>완료했어요</Text>
              </Pressable>
            ) : focusItem.startMin > nowMin ? (
              <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="수정">
                <Text style={styles.edit}>수정</Text>
              </Pressable>
            ) : null}
          </>
        ) : focusGap ? (
          <>
            <Text style={styles.centerTitle}>빈 시간</Text>
            {emptyCenterLines(focusGap.startMin, focusGap.endMin, nowMin, !selection && Boolean(currentGap)).map(line => (
              <Text key={line} style={styles.centerSub}>{line}</Text>
            ))}
            <Pressable onPress={() => onFill(focusGap.startMin)} accessibilityRole="button" accessibilityLabel="채우기" style={styles.cta}>
              <Text style={styles.ctaText}>+ 채우기</Text>
            </Pressable>
          </>
        ) : (
          <Text style={styles.centerTitle}>빈 시간</Text>
        )}
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hour: { position: 'absolute', width: 32, textAlign: 'center', fontSize: 13, lineHeight: 16, fontWeight: '500', color: '#5B6B78' },
  sleep: { position: 'absolute', width: 56, alignItems: 'center' },
  sleepText: { color: '#5B6B78', fontSize: 12, lineHeight: 14, fontWeight: '600' },
  mark: { position: 'absolute', alignItems: 'center' },
  sliceName: { color: '#0F1419', fontWeight: '600', textAlign: 'center' },
  dot: { position: 'absolute', width: 14, height: 14, borderRadius: 7 },
  check: { backgroundColor: '#0F1419', alignItems: 'center', justifyContent: 'center' },
  checkText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12, lineHeight: 14 },
  callout: { position: 'absolute', backgroundColor: '#FFFFFF', borderWidth: 1, borderRadius: 10, paddingHorizontal: 4, paddingVertical: 4 },
  calloutText: { color: '#0F1419', fontSize: 13, fontWeight: '600' },
  center: { position: 'absolute', alignItems: 'center' },
  centerTitle: { color: '#0F1419', fontSize: 22, lineHeight: 28, fontWeight: '700', textAlign: 'center' },
  centerSub: { color: '#0F1419', fontSize: 16, lineHeight: 22, fontWeight: '700', textAlign: 'center' },
  future: { color: '#3F6212', fontSize: 14, lineHeight: 20, fontWeight: '600', marginTop: 2 },
  edit: { marginTop: 6, color: '#536471', fontSize: 15, textDecorationLine: 'underline' },
  cta: { marginTop: 8, minWidth: 120, height: 44, borderRadius: 22, backgroundColor: '#0F1419', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
