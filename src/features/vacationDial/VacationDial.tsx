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
  donutSlicePath,
  dialRadii,
  adjacentSlices,
  minuteToAngle,
  modelHasOverlap,
  polarPoint,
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
  needleTipRadius,
  nudgeTitleFromNeedle,
  sliceChordWidth,
  sliceIconSizeForChord,
  sliceLabelInk,
  sliceLabelMode,
  clampTitleToViewport,
  titleHitsPoint,
  titleInsideViewport,
} from './labels';
import { ACTIVE_POP_OUT, PAST_OPACITY, UPCOMING_OPACITY } from './layout';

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
      const next = Math.min(1.85, Math.max(1, pinchStart.get() * event.scale));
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
  const popOut = camera.mode === 'focus' ? ACTIVE_POP_OUT : 0;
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
      const calloutPoint = polarPoint(cx, cy, radii.outerR + 18, slice.midAngle);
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
  }, [model.activities, camera.scale, camera.dialSize, focusedId, twoTrack, cx, cy, tokens.bg.canvas, tokens.bg.surface]);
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
    return chosen;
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
            {model.gaps.flatMap(gap => gap.pieces.map(piece => (
              <Path
                key={`${gap.id}-${piece.startMin}`}
                d={donutSlicePath(cx, cy, outerR, innerR, minuteToAngle(piece.startMin), minuteToAngle(piece.endMin === 1440 ? 0 : piece.endMin))}
                fill={tokens.bg.canvas}
                stroke={tokens.border.subtle}
                strokeWidth={1}
                opacity={camera.mode === 'focus' ? 0.9 : 1}
              />
            )))}
            {model.activities.flatMap(slice => {
              const focused = slice.id === focusedId && camera.mode === 'focus';
              const radii = trackRadii(camera.dialSize, slice.track, twoTrack);
              const outer = focused ? radii.outerR + ACTIVE_POP_OUT : radii.outerR;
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
                  x1={cx}
                  y1={cy}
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
    maxWidth: FOCUS_TITLE_WIDTH,
    textAlign: 'center',
  },
  leader: {
    width: 8,
    height: 1,
  },
});
