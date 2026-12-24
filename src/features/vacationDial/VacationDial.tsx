import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { categoryColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import ActivityIcon from '../../components/ActivityIcon';
import {
  DIAL_SPRING,
  applyCameraPoint,
  type DialCamera,
  type ViewportSize,
} from './camera';
import {
  FOCAL_POP_OUT,
  arcStrokePath,
  donutSlicePath,
  dialRadii,
  adjacentSlices,
  findSliceAtMinute,
  freeTimeProgress,
  minuteToAngle,
  modelHasOverlap,
  nightArcPath,
  nightArcRadius,
  polarPoint,
  spanOverlapsFocalWindow,
  splitSpanAtMinute,
  trackRadii,
  type DialModel,
  type DialSlice,
} from './geometry';
import { hitTestDial } from './hitTest';
import {
  FOCUS_TITLE_FONT,
  FOCUS_TITLE_GAP,
  FOCUS_TITLE_HEIGHT,
  FOCUS_TITLE_LINE,
  FOCUS_TITLE_WIDTH,
  HOUR_TITLE_GAP,
  NEEDLE_DOT_RADIUS,
  SLICE_ICON_SIZE,
  focusTitleAnchorId,
  focusTitleCandidateIds,
  hourLabelRadius,
  iconOverlayOrigin,
  needleStartRadius,
  needleTipRadius,
  nudgeTitleFromNeedle,
  separateTitleBoxes,
  sliceChordWidth,
  sliceIconSizeForChord,
  sliceLabelInk,
  sliceLabelMode,
  clampTitleToViewport,
  titleHitsPoint,
  titleInsideViewport,
} from './labels';
import { PAST_OPACITY, UPCOMING_OPACITY } from './layout';
import {
  focusTitle,
  liveStateForSlice,
  minutesUntilNext,
} from './focus';

type Props = {
  model: DialModel;
  camera: DialCamera;
  viewport: ViewportSize;
  nowMin: number | null;
  focusedId: string | null;
  reduceMotion: boolean;
  onSlicePress: (slice: DialSlice) => void;
  onToggleMode: () => void;
  onPinchEnd: (scale: number) => void;
  centerMode?: 'focus' | 'overview';
  scheduleCount?: number;
};

function sliceFill(slice: DialSlice, canvas: string, surface: string): string {
  if (slice.kind === 'gap') return surface;
  return categoryColor(slice.category).ink;
}

function sliceOpacity(
  slice: DialSlice,
  camera: DialCamera,
  nowMin: number | null,
  focusedId: string | null,
): number {
  if (camera.mode !== 'focus') return 1;
  if (spanOverlapsFocalWindow(slice.startMin, slice.endMin, camera.focusMinute)) return 1;
  if (slice.id === focusedId) return 1;
  if (nowMin == null) return UPCOMING_OPACITY;
  const end = slice.endMin > 1440 ? slice.endMin : slice.endMin;
  const past = slice.kind === 'activity' && (
    slice.wrapsMidnight
      ? false
      : end <= nowMin
  );
  if (past) return PAST_OPACITY;
  return UPCOMING_OPACITY;
}

export default function VacationDial({
  model,
  camera,
  viewport,
  nowMin,
  focusedId,
  reduceMotion,
  onSlicePress,
  onToggleMode,
  onPinchEnd,
  centerMode = 'focus',
  scheduleCount = 0,
}: Props) {
  const { tokens } = useDesignTheme();
  const scale = useSharedValue(camera.scale);
  const tx = useSharedValue(camera.translateX);
  const ty = useSharedValue(camera.translateY);
  const pinchStart = useSharedValue(camera.scale);

  useEffect(() => {
    if (reduceMotion) {
      scale.set(camera.scale);
      tx.set(camera.translateX);
      ty.set(camera.translateY);
      return;
    }
    scale.set(withSpring(camera.scale, DIAL_SPRING));
    tx.set(withSpring(camera.translateX, DIAL_SPRING));
    ty.set(withSpring(camera.translateY, DIAL_SPRING));
  }, [camera.scale, camera.translateX, camera.translateY, reduceMotion, scale, tx, ty]);

  const twoTrack = modelHasOverlap(model);
  const { cx, cy, outerR, innerR, labelR } = dialRadii(camera.dialSize);
  const originX = (viewport.width - camera.dialSize) / 2;
  const originY = (viewport.height - camera.dialSize) / 2;

  const handleTap = (x: number, y: number) => {
    const hit = hitTestDial({ x, y, model, camera, viewport });
    if (hit) onSlicePress(hit);
  };

  const tap = Gesture.Tap()
    .numberOfTaps(1)
    .maxDuration(250)
    .onEnd(event => {
      scheduleOnRN(handleTap, event.x, event.y);
    });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(280)
    .onEnd(() => {
      scheduleOnRN(onToggleMode);
    });
  const pinch = Gesture.Pinch()
    .onBegin(() => {
      pinchStart.set(scale.get());
    })
    .onUpdate(event => {
      const next = Math.min(1.08, Math.max(1, pinchStart.get() * event.scale));
      scale.set(next);
    })
    .onEnd(() => {
      scheduleOnRN(onPinchEnd, scale.get());
    });
  const pan = Gesture.Pan()
    .onUpdate(event => {
      if (scale.get() <= 1.05) return;
      tx.set(camera.translateX + event.translationX);
      ty.set(camera.translateY + event.translationY);
    })
    .onEnd(() => {
      if (reduceMotion) {
        tx.set(camera.translateX);
        ty.set(camera.translateY);
        return;
      }
      tx.set(withSpring(camera.translateX, DIAL_SPRING));
      ty.set(withSpring(camera.translateY, DIAL_SPRING));
    });

  const gesture = Gesture.Simultaneous(
    pinch,
    pan,
    Gesture.Exclusive(doubleTap, tap),
  );

  const motion = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.get() },
      { translateY: ty.get() },
      { scale: scale.get() },
    ],
  }));

  const hours = [0, 6, 12, 18];
  const popOut = camera.mode === 'focus' ? FOCAL_POP_OUT : 0;
  const poppedOuter = outerR + popOut;
  const hourR = hourLabelRadius(outerR, labelR, popOut, camera.dialSize);
  const needle = nowMin == null ? null : polarPoint(cx, cy, needleTipRadius(outerR, popOut), minuteToAngle(nowMin));

  const labels = useMemo(() => {
    return model.activities.flatMap(slice => {
      const radii = trackRadii(camera.dialSize, slice.track, twoTrack);
      const midR = (radii.outerR + radii.innerR) / 2;
      const fitted = sliceLabelMode({
        durationMin: slice.durationMin,
        scale: camera.scale,
        isFocused: slice.id === focusedId,
        narrow: slice.durationMin < 90,
        iconRadius: midR,
      });
      if (fitted === 'none' || fitted === 'center') return [];
      const chord = sliceChordWidth(midR, slice.durationMin);
      const iconSize = sliceIconSizeForChord(chord, camera.scale);
      const iconPoint = polarPoint(cx, cy, midR, slice.midAngle);
      const pop = camera.mode === 'focus' && spanOverlapsFocalWindow(slice.startMin, slice.endMin, camera.focusMinute)
        ? FOCAL_POP_OUT
        : 0;
      const calloutPoint = polarPoint(cx, cy, radii.outerR + pop + 14, slice.midAngle);
      return [{
        slice,
        mode: fitted,
        iconPoint,
        calloutPoint,
        iconSize: iconSize ?? SLICE_ICON_SIZE,
        showIcon: iconSize != null,
        fill: sliceFill(slice, tokens.bg.canvas, tokens.bg.surface),
      }];
    });
  }, [model.activities, camera.scale, camera.dialSize, camera.mode, camera.focusMinute, focusedId, twoTrack, cx, cy, tokens.bg.canvas, tokens.bg.surface]);
  const titleAnchorId = camera.mode === 'focus'
    ? focusTitleAnchorId({ focusedId, activities: model.activities, nowMin })
    : focusedId;
  const titleAnchor = titleAnchorId ? model.activities.find(row => row.id === titleAnchorId) ?? null : null;
  const neighbors = titleAnchor ? adjacentSlices(model, titleAnchor) : { prev: null, next: null };
  const hourPoints = hours.map(hour => polarPoint(cx, cy, hourR, minuteToAngle(hour * 60)));
  const needleScreen = needle
    ? applyCameraPoint(originX + needle.x, originY + needle.y, camera, viewport)
    : null;
  const focusTitles = (() => {
    if (camera.mode !== 'focus') return [];
    const candidates = focusTitleCandidateIds({
      anchorId: titleAnchorId,
      activities: model.activities,
      neighborIds: [neighbors.prev?.kind === 'activity' ? neighbors.prev.id : null, neighbors.next?.kind === 'activity' ? neighbors.next.id : null],
    });
    const chosen: { id: string; name: string; point: { x: number; y: number }; focused: boolean }[] = [];
    for (const id of candidates) {
      const row = labels.find(item => item.slice.id === id);
      if (!row) continue;
      if (!spanOverlapsFocalWindow(row.slice.startMin, row.slice.endMin, camera.focusMinute)) continue;
      const local = row.mode === 'callout' ? row.calloutPoint : row.iconPoint;
      if (hourPoints.some(hour => titleHitsPoint(local, hour, HOUR_TITLE_GAP))) continue;
      const projected = applyCameraPoint(originX + local.x, originY + local.y, camera, viewport);
      const point = clampTitleToViewport(nudgeTitleFromNeedle(projected, needleScreen), viewport);
      if (!titleInsideViewport(projected, viewport)) continue;
      if (chosen.some(other => titleHitsPoint(point, other.point, FOCUS_TITLE_GAP))) continue;
      chosen.push({
        id,
        name: row.slice.name ?? '',
        point,
        focused: id === titleAnchorId,
      });
    }
    const separated = separateTitleBoxes(chosen);
    return chosen.map(title => {
      const moved = separated.find(row => row.id === title.id);
      return moved ? { ...title, point: clampTitleToViewport(moved.point, viewport) } : title;
    });
  })();
  const overviewTitleIds = camera.mode === 'focus'
    ? new Set<string>()
    : new Set(labels.filter(row => row.mode === 'icon-text').map(row => row.slice.id));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        testID="vacation-dial"
        style={[styles.stage, { width: viewport.width, height: viewport.height }]}
      >
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: originX,
              top: originY,
              width: camera.dialSize,
              height: camera.dialSize,
            },
            motion,
          ]}
        >
          <Svg width={camera.dialSize} height={camera.dialSize}>
            <Circle cx={cx} cy={cy} r={outerR} fill={tokens.bg.surface} />
            <Path
              d={nightArcPath(cx, cy, nightArcRadius(outerR, camera.mode === 'focus'))}
              stroke="#CBD5E1"
              strokeWidth={2}
              fill="none"
            />
            {model.gaps.flatMap(gap => {
              const inWindow = spanOverlapsFocalWindow(gap.startMin, gap.endMin, camera.focusMinute);
              const outer = camera.mode === 'focus' && inWindow ? outerR + FOCAL_POP_OUT : outerR;
              return gap.pieces.map(piece => (
                <Path
                  key={`${gap.id}-${piece.startMin}`}
                  d={donutSlicePath(cx, cy, outer, innerR, minuteToAngle(piece.startMin), minuteToAngle(piece.endMin === 1440 ? 0 : piece.endMin))}
                  fill={tokens.bg.canvas}
                  stroke={tokens.border.subtle}
                  strokeWidth={1}
                  opacity={camera.mode === 'focus' ? (inWindow ? 1 : 0.9) : 1}
                />
              ));
            })}
            {model.activities.flatMap(slice => {
              const radii = trackRadii(camera.dialSize, slice.track, twoTrack);
              const inWindow = spanOverlapsFocalWindow(slice.startMin, slice.endMin, camera.focusMinute);
              const outer = camera.mode === 'focus' && inWindow ? radii.outerR + FOCAL_POP_OUT : radii.outerR;
              const live = nowMin == null ? null : liveStateForSlice(slice, nowMin);
              const ink = categoryColor(slice.category).ink;
              const pastel = categoryColor(slice.category).tile;
              if (live?.isNow && camera.mode === 'focus') {
                const split = splitSpanAtMinute(slice.startMin, slice.endMin, nowMin ?? slice.startMin);
                const paths = [];
                if (split.elapsed) {
                  paths.push(
                    <Path
                      key={`${slice.id}-elapsed`}
                      d={donutSlicePath(cx, cy, outer, radii.innerR, minuteToAngle(split.elapsed.startMin), minuteToAngle(split.elapsed.endMin % 1440))}
                      fill={pastel}
                    />,
                  );
                }
                if (split.remaining) {
                  paths.push(
                    <Path
                      key={`${slice.id}-remaining`}
                      d={donutSlicePath(cx, cy, outer, radii.innerR, minuteToAngle(split.remaining.startMin), minuteToAngle(split.remaining.endMin % 1440))}
                      fill={ink}
                    />,
                  );
                }
                const divider = polarPoint(cx, cy, outer, minuteToAngle(nowMin ?? 0));
                const dividerInner = polarPoint(cx, cy, radii.innerR, minuteToAngle(nowMin ?? 0));
                paths.push(
                  <Line
                    key={`${slice.id}-now`}
                    x1={dividerInner.x}
                    y1={dividerInner.y}
                    x2={divider.x}
                    y2={divider.y}
                    stroke="#0F1419"
                    strokeWidth={1}
                  />,
                );
                return paths;
              }
              return slice.pieces.map(piece => (
                <Path
                  key={`${slice.id}-${piece.startMin}`}
                  d={donutSlicePath(
                    cx,
                    cy,
                    outer,
                    radii.innerR,
                    minuteToAngle(piece.startMin),
                    minuteToAngle(piece.endMin >= 1440 && piece.endMin % 1440 === 0 ? 0 : piece.endMin),
                  )}
                  fill={sliceFill(slice, tokens.bg.canvas, tokens.bg.surface)}
                  opacity={sliceOpacity(slice, camera, nowMin, focusedId)}
                />
              ));
            })}
            {nowMin != null && camera.mode === 'focus' && findSliceAtMinute(model, nowMin)?.kind !== 'activity' ? (() => {
              const next = [...model.activities].sort((a, b) => a.startMin - b.startMin).find(slice => slice.startMin > nowMin);
              const progress = freeTimeProgress(nowMin, next?.startMin ?? null);
              if (!progress) return null;
              return (
                <Path
                  d={arcStrokePath(cx, cy, (outerR + innerR) / 2, progress.startMin, progress.endMin)}
                  stroke="#536471"
                  strokeWidth={2}
                  fill="none"
                />
              );
            })() : null}
            {hours.map(hour => {
              const inner = polarPoint(cx, cy, poppedOuter - 2, minuteToAngle(hour * 60));
              const outer = polarPoint(cx, cy, poppedOuter + 4, minuteToAngle(hour * 60));
              return (
                <Line
                  key={`tick-${hour}`}
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={tokens.text.muted}
                  strokeWidth={1}
                />
              );
            })}
            {needle && nowMin != null ? (
              <G>
                <Line
                  x1={polarPoint(cx, cy, needleStartRadius(innerR), minuteToAngle(nowMin)).x}
                  y1={polarPoint(cx, cy, needleStartRadius(innerR), minuteToAngle(nowMin)).y}
                  x2={needle.x}
                  y2={needle.y}
                  stroke="#0F1419"
                  strokeWidth={2}
                />
                <Circle cx={needle.x} cy={needle.y} r={NEEDLE_DOT_RADIUS} fill="#0F1419" />
              </G>
            ) : null}
          </Svg>
          <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="vacation-dial-labels">
            {hours.map(hour => {
              const point = polarPoint(cx, cy, hourR, minuteToAngle(hour * 60));
              return (
                <Text
                  key={`hour-${hour}`}
                  style={[
                    styles.hour,
                    {
                      color: tokens.text.secondary,
                      left: point.x - 12,
                      top: point.y - 8,
                    },
                  ]}
                >
                  {String(hour).padStart(2, '0')}
                </Text>
              );
            })}
            {([6, 18] as const).map(hour => {
              const point = polarPoint(cx, cy, hourR, minuteToAngle(hour * 60));
              const side = hour === 6 ? 18 : -32;
              return (
                <View
                  key={`sky-${hour}`}
                  style={{ position: 'absolute', left: point.x + side, top: point.y - 7, width: 14, height: 14 }}
                >
                  <Svg width={14} height={14}>
                    {hour === 6 ? (
                      <G>
                        <Circle cx={7} cy={7} r={3} stroke="#5B6B78" strokeWidth={1.25} fill="none" />
                        <Line x1={7} y1={1} x2={7} y2={2.5} stroke="#5B6B78" strokeWidth={1.25} />
                        <Line x1={7} y1={11.5} x2={7} y2={13} stroke="#5B6B78" strokeWidth={1.25} />
                        <Line x1={1} y1={7} x2={2.5} y2={7} stroke="#5B6B78" strokeWidth={1.25} />
                        <Line x1={11.5} y1={7} x2={13} y2={7} stroke="#5B6B78" strokeWidth={1.25} />
                      </G>
                    ) : (
                      <Path
                        d="M8.2 2.2 A4.6 4.6 0 1 0 8.2 11.8 A3.5 3.5 0 1 1 8.2 2.2"
                        stroke="#5B6B78"
                        strokeWidth={1.25}
                        fill="none"
                      />
                    )}
                  </Svg>
                </View>
              );
            })}
            {labels.map(({ slice, mode, iconPoint, fill, iconSize, showIcon }) => {
              const iconOrigin = iconOverlayOrigin(iconPoint, iconSize);
              const ink = sliceLabelInk(fill);
              const showTitle = overviewTitleIds.has(slice.id);
              const glyph = Math.max(iconSize, SLICE_ICON_SIZE);
              const glyphScale = iconSize / glyph;
              return (
                <View key={`label-${slice.id}`} pointerEvents="none">
                  {showIcon ? (
                    <View
                      style={[
                        styles.sliceIcon,
                        { left: iconOrigin.left, top: iconOrigin.top, width: iconSize, height: iconSize },
                      ]}
                    >
                      <View style={{ transform: [{ scale: glyphScale }] }}>
                        <ActivityIcon
                          activity={{
                            emojiKey: slice.emojiKey ?? slice.category ?? 'rest',
                            category: (slice.category ?? 'rest') as never,
                          }}
                          size={glyph}
                          flat
                          color={ink}
                        />
                      </View>
                    </View>
                  ) : null}
                  {showTitle ? (
                    <View
                      style={[
                        styles.sliceNameWrap,
                        {
                          left: iconOrigin.left + iconSize + 4,
                          top: iconOrigin.top,
                          width: 72,
                          alignItems: 'flex-start',
                          backgroundColor: 'transparent',
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.sliceName, { color: ink, fontWeight: '600' }]}
                      >
                        {slice.name ?? ''}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          <View
            pointerEvents="none"
            testID="vacation-dial-center"
            style={[
              styles.centerHole,
              {
                left: cx - innerR + 4,
                top: cy - innerR + 4,
                width: (innerR - 4) * 2,
                height: (innerR - 4) * 2,
              },
            ]}
          >
            {model.activities.length === 0 ? null : centerMode === 'overview' ? (
              <>
                <Text style={[styles.centerTitle, { color: tokens.text.primary }]}>24시간 하루</Text>
                <Text style={[styles.centerSub, { color: tokens.text.secondary }]}>{scheduleCount}개 일정</Text>
              </>
            ) : (() => {
              const current = nowMin == null ? null : findSliceAtMinute(model, nowMin);
              const next = nowMin == null
                ? null
                : [...model.activities].sort((a, b) => a.startMin - b.startMin).find(slice => slice.startMin > nowMin) ?? null;
              const live = current ? liveStateForSlice(current, nowMin) : null;
              const gap = !current || current.kind === 'gap';
              const remain = gap
                ? (next && nowMin != null ? minutesUntilNext(nowMin, next.startMin) : null)
                : live?.remainingMin ?? null;
              return (
                <>
                  {current?.kind === 'activity' ? (
                    <ActivityIcon
                      activity={{
                        emojiKey: current.emojiKey ?? current.category ?? 'rest',
                        category: (current.category ?? 'rest') as never,
                      }}
                      size={20}
                      flat
                      color={tokens.text.primary}
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.centerTitle,
                      { color: tokens.text.primary, fontSize: camera.dialSize <= 240 ? 12 : 13 },
                    ]}
                  >
                    {gap ? '자유 시간' : focusTitle(current)}
                  </Text>
                  {remain != null ? (
                    <Text style={[styles.centerRemain, { color: tokens.text.primary }]}>{remain}분</Text>
                  ) : null}
                  <Text style={[styles.centerSub, { color: tokens.text.secondary }]}>
                    {gap ? '다음 일정까지' : '남음'}
                  </Text>
                </>
              );
            })()}
          </View>
        </Animated.View>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="vacation-dial-titles">
          {focusTitles.map(title => (
            <View
              key={`title-${title.id}`}
              style={[
                styles.focusTitle,
                {
                  left: title.point.x - FOCUS_TITLE_WIDTH / 2,
                  top: title.point.y - FOCUS_TITLE_HEIGHT / 2,
                  backgroundColor: tokens.bg.canvas,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.focusTitleText,
                  {
                    color: tokens.text.primary,
                    fontWeight: title.focused ? '700' : '600',
                  },
                ]}
              >
                {title.name}
              </Text>
            </View>
          ))}
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  stage: {
    overflow: 'hidden',
  },
  hour: {
    position: 'absolute',
    width: 24,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  sliceIcon: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliceLabel: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 88,
  },
  sliceNameWrap: {
    position: 'absolute',
    width: 72,
    alignItems: 'flex-start',
  },
  sliceName: {
    fontSize: FOCUS_TITLE_FONT,
    lineHeight: FOCUS_TITLE_LINE,
    fontWeight: '600',
    maxWidth: 72,
  },
  centerHole: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  centerTitle: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    width: '100%',
  },
  centerRemain: {
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  centerSub: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  focusTitle: {
    position: 'absolute',
    width: FOCUS_TITLE_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusTitleText: {
    fontSize: FOCUS_TITLE_FONT,
    lineHeight: FOCUS_TITLE_LINE,
    fontWeight: '600',
    textAlign: 'center',
  },
  leader: {
    width: 8,
    height: 1,
  },
});
