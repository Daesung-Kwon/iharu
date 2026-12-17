/**
 * TimelineView V2 컴포넌트
 * 30분 단위 타임라인 표시 + 활동 시간만큼 블록 표시
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React, { useRef, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { TIMELINE_CONFIG } from '../constants/config';
import { ScheduleItem, Activity } from '../types';
import ActivityIcon from './ActivityIcon';
import IconTile from './IconTile';
import { ActivityMaterialColors } from '../constants/materialDesign';
import { activityMarker, slotLabelCollidesWithNow } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';
import { SoftPopColors } from '../constants/theme';
import { uiGlyph } from '../constants/activityIcons';
import { layoutTimelineItems, minuteToY, slotOverlapsSpan, timelineHourRange, toMinutes } from '../utils/timelineLayout';

// Gap between a block and the slot grid lines, and the smallest block we still draw (10-min items).
const BLOCK_INSET = 4;
/** Breathing room above the first slot so the top block is never cut by the scroll edge. */
export const TIMELINE_TOP_PADDING = 12;
/** Minimum gap kept above a block that would otherwise touch the viewport top. */
const TIMELINE_TOP_GAP = 16;

/**
 * Initial scroll offset that never cuts through a block: start from the anchor
 * (now, or the first activity) and, if the viewport top would land inside a
 * block, move it up to just above that block.
 */
export function timelineInitialScrollY(
  anchorY: number,
  blocks: { top: number; height: number }[],
  lead = 16,
): number {
  let y = Math.max(0, anchorY - lead);
  for (const b of blocks) {
    const top = b.top + TIMELINE_TOP_PADDING;
    // Keep the viewport top clear of the block's rounded top edge.
    if (top - TIMELINE_TOP_GAP < y && top + b.height > y) y = Math.max(0, top - TIMELINE_TOP_GAP);
  }
  return y;
}
const MIN_BLOCK_HEIGHT = 22;
// timeLabel (80) + timelineContainer (32) + contentArea paddingLeft (12)
const BLOCK_LAYER_LEFT = 124;
// Blocks shorter than this (about 45 min) use the one-row layout so icon and text never overflow.
const FULL_BLOCK_MIN_HEIGHT = 88;
// The slot label sits below the slot top (timeLabel paddingTop 8 + half a 14pt line), so the
// now-pill collision check measures from the label centre, not the slot start.
const TIME_LABEL_CENTER_OFFSET = 16;

interface TimelineViewV2Props {
  scheduleItems: ScheduleItem[];
  onTimeSlotPress?: (time: string) => void;
  onRemoveItem?: (itemId: string) => void;
  draggingActivity?: Activity | null;
  initialScrollTime?: string;
  contentPaddingBottom?: number;
  showNowLine?: boolean;
  /** Past day: no '+ 활동 추가' slots and no delete buttons. */
  readOnly?: boolean;
}

export default function TimelineViewV2({
  scheduleItems,
  onTimeSlotPress,
  onRemoveItem,
  readOnly = false,
  draggingActivity,
  initialScrollTime = '07:00',
  contentPaddingBottom,
  showNowLine = false,
}: TimelineViewV2Props) {
  const scrollViewRef = useRef<ScrollView>(null);
  const { tokens } = useDesignTheme();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!showNowLine) return;
    const tick = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(tick);
  }, [showNowLine]);
  // 06:00~22:00 by default, widened to whole hours that cover every item.
  const itemSpans = scheduleItems.map(item => ({
    id: item.id,
    startTime: item.startTime,
    endTime: item.endTime,
    durationMinutes: item.activity?.durationMinutes,
  }));
  const range = timelineHourRange(
    itemSpans,
    TIMELINE_CONFIG.DEFAULT_START_HOUR,
    TIMELINE_CONFIG.DEFAULT_END_HOUR,
    TIMELINE_CONFIG.START_HOUR,
    TIMELINE_CONFIG.END_HOUR,
  );
  // 30분 단위로 타임라인 슬롯 생성
  const timeSlots: string[] = [];
  for (let hour = range.startHour; hour < range.endHour; hour++) {
    for (let minute = 0; minute < 60; minute += TIMELINE_CONFIG.INTERVAL_MINUTES) {
      const timeString = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      timeSlots.push(timeString);
    }
  }

  // 드래그 중인 활동이 특정 시간에 놓이면 겹치는지 확인
  const wouldConflict = (time: string, draggingActivity: Activity | null): boolean => {
    if (!draggingActivity) return false;

    const [hours, minutes] = time.split(':').map(Number);
    const startMinutes = hours * 60 + minutes;
    const endMinutes = startMinutes + draggingActivity.durationMinutes;

    const endHours = Math.floor(endMinutes / 60);
    const endMins = endMinutes % 60;
    const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;

    for (const item of scheduleItems) {
      const [itemStartHours, itemStartMins] = item.startTime.split(':').map(Number);
      const [itemEndHours, itemEndMins] = item.endTime.split(':').map(Number);
      const itemStart = itemStartHours * 60 + itemStartMins;
      const itemEnd = itemEndHours * 60 + itemEndMins;

      // 겹치는지 체크
      if (startMinutes < itemEnd && endMinutes > itemStart) {
        return true;
      }
    }
    return false;
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    return `${hours}:${minutes}`;
  };

  const grid = {
    startHour: range.startHour,
    endHour: range.endHour,
    slotMinutes: TIMELINE_CONFIG.INTERVAL_MINUTES,
    slotHeight: TIMELINE_CONFIG.SLOT_HEIGHT,
  };

  // Items sit at their true minute offset (e.g. 15:50), not only on 30-minute slots.
  const blocks = useMemo(
    () => layoutTimelineItems(itemSpans, grid),
    [scheduleItems, range.startHour, range.endHour],
  );
  const itemById = new Map(scheduleItems.map(item => [item.id, item]));

  const isSlotCovered = (time: string): boolean => {
    const slotMin = toMinutes(time);
    return blocks.some(b => slotOverlapsSpan(slotMin, grid.slotMinutes, b.startMin, b.endMin));
  };

  // 특정 시간의 인덱스 찾기
  const getTimeIndex = (time: string): number => {
    return timeSlots.findIndex(slot => slot === time);
  };

  const nowMinute = now.getHours() * 60 + now.getMinutes();
  // Outside the shown hours there is no line to draw (e.g. 23:00 on a 06~22 grid).
  const nowVisible = showNowLine
    && nowMinute >= range.startHour * 60 && nowMinute <= range.endHour * 60;
  const nowLineOffset = useMemo(() => {
    if (!nowVisible) return 0;
    return Math.max(0, minuteToY(nowMinute, grid));
  }, [nowVisible, nowMinute, range.startHour]);

  useEffect(() => {
    const firstBlockTop = blocks.length > 0 ? Math.min(...blocks.map(b => b.top)) + TIMELINE_TOP_PADDING : 0;
    // Show the current time when it is on screen hours; otherwise the first activity.
    const anchorY = nowVisible ? nowLineOffset + TIMELINE_TOP_PADDING - 144 : firstBlockTop;
    const targetY = timelineInitialScrollY(anchorY, blocks, nowVisible ? 0 : 16);
    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, targetY),
        animated: true,
      });
    }, 100);
    return () => clearTimeout(timer);
  }, [initialScrollTime, nowVisible, scheduleItems.length, range.startHour, blocks]);

  return (
    <ScrollView
      ref={scrollViewRef}
      style={styles.container}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingTop: TIMELINE_TOP_PADDING },
        contentPaddingBottom !== undefined && { paddingBottom: contentPaddingBottom },
      ]}
      showsVerticalScrollIndicator={true}
    >
      <View>
      {nowVisible && (
        <View pointerEvents="none" style={[styles.nowLine, { top: nowLineOffset + TIMELINE_TOP_PADDING }]}>
          <View style={[styles.nowPill, { backgroundColor: tokens.text.primary }]}>
            <Text style={[styles.nowPillText, { color: tokens.text.inverse }]}>
              {`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`}
            </Text>
          </View>
          <View style={[styles.nowDot, { backgroundColor: tokens.text.primary }]} />
          <View style={[styles.nowHair, { backgroundColor: tokens.text.primary }]} />
        </View>
      )}
      {timeSlots.map((time, index) => {
        const covered = isSlotCovered(time);
        // 빈 슬롯 - 드롭 가능 (일정 블록은 아래 오버레이에 실제 분 단위 위치로 그림)
        const hasConflict = draggingActivity ? wouldConflict(time, draggingActivity) : false;

        return (
          <View key={time} style={[styles.timeSlot, { height: TIMELINE_CONFIG.SLOT_HEIGHT }]}>
            {/* Time Label */}
            <View style={styles.timeLabel}>
              {nowVisible && slotLabelCollidesWithNow(toMinutes(time) + (TIME_LABEL_CENTER_OFFSET * TIMELINE_CONFIG.INTERVAL_MINUTES) / TIMELINE_CONFIG.SLOT_HEIGHT, nowMinute, TIMELINE_CONFIG.SLOT_HEIGHT, TIMELINE_CONFIG.INTERVAL_MINUTES) ? null : (
                <Text style={[styles.timeText, styles.tabular]}>
                  {formatTime(time)}
                </Text>
              )}
            </View>

            {/* Timeline Line */}
            <View style={styles.timelineContainer}>
              <View style={[styles.timelineDot, covered && styles.timelineDotActive]} />
              {index < timeSlots.length - 1 && (
                <View style={[styles.timelineLine, covered && styles.timelineLineActive]} />
              )}
            </View>

            {/* Drop Zone */}
            <View style={styles.contentArea}>
              <Pressable
                style={({ pressed }) => [
                  styles.dropZone,
                  draggingActivity && !hasConflict && styles.dropZoneActive,
                  hasConflict && styles.dropZoneConflict,
                  pressed && !hasConflict && styles.dropZonePressed,
                  readOnly && styles.dropZoneReadOnly,
                ]}
                onPress={() => onTimeSlotPress?.(time)}
                disabled={hasConflict || readOnly}
              >
                {hasConflict && !readOnly ? (
                  <View style={styles.conflictLabel}>
                    <IconTile
                      name={uiGlyph('overlap').icon}
                      size={28}
                      tileColor={uiGlyph('overlap').tile}
                    />
                    <Text style={[styles.dropZoneText, styles.dropZoneTextConflict]}>시간 겹침</Text>
                  </View>
                ) : (
                <Text style={[
                  styles.dropZoneText,
                  { color: tokens.text.muted },
                  draggingActivity && !hasConflict && styles.dropZoneTextActive,
                ]}>
                  {readOnly
                    ? ''
                    : draggingActivity
                      ? `${draggingActivity.name} 추가`
                      : '+ 활동 추가'
                  }
                </Text>
                )}
              </Pressable>
            </View>
          </View>
        );
      })}

      {/* Schedule blocks at their true minute offset; overlapping items share the width in lanes */}
      <View pointerEvents="box-none" style={styles.blockLayer}>
        {blocks.map(block => {
          const scheduleItem = itemById.get(block.id);
          if (!scheduleItem) return null;
          const marker = activityMarker(scheduleItem.activity?.category, tokens);
          const colorScheme = ActivityMaterialColors[scheduleItem.activity?.colorKey || 'blue'];
          const blockHeight = block.height;
          const isShort = blockHeight < FULL_BLOCK_MIN_HEIGHT;
          return (
            <View
              key={block.id}
              pointerEvents="box-none"
              style={[
                styles.blockSlot,
                {
                  top: block.top + BLOCK_INSET + TIMELINE_TOP_PADDING,
                  height: Math.max(blockHeight - BLOCK_INSET * 2, MIN_BLOCK_HEIGHT),
                  left: `${(block.lane / block.laneCount) * 100}%`,
                  width: `${100 / block.laneCount}%`,
                },
              ]}
            >
              <View style={[
                styles.scheduleBlock,
                isShort && styles.scheduleBlockShort,
                {
                  backgroundColor: tokens.tintCards ? colorScheme.surface : '#F7F9F9',
                  borderLeftColor: tokens.tintCards ? colorScheme.main : marker.ink,
                  borderLeftWidth: tokens.tintCards ? 6 : 4,
                  borderWidth: tokens.tintCards ? 2 : 1,
                  borderColor: tokens.tintCards ? SoftPopColors.white : tokens.border.subtle,
                  flex: 1,
                }
              ]}>
                <View style={styles.scheduleBlockHeader}>
                  <View style={styles.scheduleEmojiWrapper}>
                    <ActivityIcon
                      activity={scheduleItem.activity}
                      size={isShort ? 22 : 36}
                      flat={!tokens.tintCards}
                      color={tokens.tintCards ? undefined : marker.ink}
                    />
                  </View>
                  <View style={[styles.scheduleInfo, isShort && styles.scheduleInfoShort]}>
                    <Text
                      style={[styles.scheduleName, isShort && styles.scheduleNameShort]}
                      // A block of one slot (30 min) or less only has room for one line.
                      numberOfLines={blockHeight > TIMELINE_CONFIG.SLOT_HEIGHT * 2 ? 2 : 1}
                      ellipsizeMode="tail"
                      lineBreakStrategyIOS="hangul-word"
                    >
                      {scheduleItem.activity?.name || '활동'}
                    </Text>
                    <Text style={[styles.scheduleTime, isShort && styles.scheduleTimeShort]} numberOfLines={1}>
                      {formatTime(scheduleItem.startTime)} - {formatTime(scheduleItem.endTime)}
                    </Text>
                  </View>
                  {!readOnly && <Pressable
                    style={({ pressed }) => [
                      styles.removeButton,
                      isShort && styles.removeButtonShort,
                      pressed && styles.removeButtonPressed
                    ]}
                    hitSlop={isShort ? 8 : undefined}
                    onPress={() => onRemoveItem?.(scheduleItem.id)}
                    accessibilityLabel={`${scheduleItem.activity?.name || '활동'} 삭제`}
                  >
                    <IconTile
                      name={uiGlyph('dismiss').icon}
                      size={isShort ? 28 : 36}
                      tileColor={uiGlyph('dismiss').tile}
                      iconColor={SoftPopColors.error}
                    />
                  </Pressable>}
                </View>
              </View>
            </View>
          );
        })}
      </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SoftPopColors.background,
  },
  contentContainer: {
    paddingBottom: 48,
  },
  nowLine: {
    position: 'absolute',
    left: 8,
    right: 48,
    height: 24,
    marginTop: -12,
    zIndex: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  nowPill: {
    minWidth: 52,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  nowPillText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
  },
  nowHair: {
    flex: 1,
    height: 1.5,
    marginLeft: 4,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  timeSlot: {
    flexDirection: 'row',
    minHeight: TIMELINE_CONFIG.SLOT_HEIGHT,
    paddingVertical: 2,
  },
  timeLabel: {
    width: 80,
    paddingRight: 12,
    paddingTop: 8,
  },
  timeText: {
    fontSize: 14,
    fontWeight: '600',
    color: SoftPopColors.textSecondary,
      },
  timelineContainer: {
    width: 32,
    alignItems: 'center',
    position: 'relative',
    alignSelf: 'stretch',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: SoftPopColors.textSecondary,
    opacity: 0.5,
    marginTop: 8,
    marginBottom: 4,
    // Soft shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  timelineDotActive: {
    opacity: 1,
    backgroundColor: SoftPopColors.primary,
    width: 20,
    height: 20,
    borderRadius: 10,
    // Stronger shadow for active
    shadowColor: SoftPopColors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 5,
    elevation: 0,
  },
  timelineLine: {
    width: 3,
    backgroundColor: SoftPopColors.textSecondary,
    flex: 1,
    opacity: 0.3,
  },
  timelineLineActive: {
    backgroundColor: SoftPopColors.primary,
    width: 4,
    opacity: 0.5,
  },
  contentArea: {
    flex: 1,
    paddingLeft: 12,
    paddingTop: 0,
    paddingBottom: 0,
    justifyContent: 'flex-start',
  },
  scheduleBlock: {
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderLeftWidth: 6,
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    // Soft floating effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
    justifyContent: 'center',
  },
  blockLayer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: BLOCK_LAYER_LEFT,
    right: 0,
    zIndex: 5,
  },
  blockSlot: {
    position: 'absolute',
    paddingRight: 4,
  },
  scheduleBlockShort: {
    paddingVertical: 2,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  scheduleInfoShort: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scheduleNameShort: {
    fontSize: 15,
    lineHeight: 18,
    marginBottom: 0,
    flexShrink: 1,
  },
  scheduleTimeShort: {
    fontSize: 12,
    lineHeight: 16,
  },
  removeButtonShort: {
    width: 28,
    height: 28,
  },
  scheduleBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scheduleEmojiWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scheduleInfo: {
    flex: 1,
  },
  scheduleName: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    marginBottom: 8,
    lineHeight: 24,
      },
  scheduleTime: {
    fontSize: 14,
    color: SoftPopColors.textSecondary,
    lineHeight: 20,
      },
  removeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
  dropZoneReadOnly: {
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  // Empty slot: a thin line with a quiet label. Still the whole row is a tap target.
  dropZone: {
    flex: 1,
    borderTopWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: TIMELINE_CONFIG.SLOT_HEIGHT - 4,
    backgroundColor: 'transparent',
  },
  dropZonePressed: {
    backgroundColor: '#FFF3EE',
  },
  dropZoneActive: {
    backgroundColor: SoftPopColors.todaySurface,
    borderColor: SoftPopColors.primary,
    borderWidth: 2,
    borderStyle: 'solid',
    // Stronger shadow when active
    shadowColor: SoftPopColors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 6,
    elevation: 0,
  },
  dropZoneText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
      },
  dropZoneTextActive: {
    opacity: 1,
    color: SoftPopColors.primary,
    fontWeight: '700',
    fontSize: 16,
      },
  dropZoneConflict: {
    backgroundColor: SoftPopColors.todaySurface,
    borderColor: SoftPopColors.error,
    borderWidth: 2,
    borderStyle: 'solid',
    opacity: 0.8,
  },
  dropZoneTextConflict: {
    opacity: 1,
    color: SoftPopColors.error,
    fontWeight: '700',
      },
  conflictLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});

