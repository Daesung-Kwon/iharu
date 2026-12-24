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
import { NEEDLE_DOT_RADIUS, SLICE_ICON_SIZE, hourLabelRadius, iconOverlayOrigin, needleTipRadius, sliceLabelInk, sliceLabelMode } from './labels';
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
      const iconPoint = polarPoint(cx, cy, midR, slice.midAngle);
      const calloutPoint = polarPoint(cx, cy, radii.outerR + 18, slice.midAngle);
      return [{ slice, mode: fitted, iconPoint, calloutPoint, fill: sliceFill(slice, tokens.bg.canvas, tokens.bg.surface) }];
    });
  }, [model.activities, camera.scale, camera.dialSize, focusedId, twoTrack, cx, cy, tokens.bg.canvas, tokens.bg.surface]);
  const focusedSlice = focusedId ? model.activities.find(row => row.id === focusedId) ?? null : null;
  const neighbors = focusedSlice ? adjacentSlices(model, focusedSlice) : { prev: null, next: null };
  const hourPoints = hours.map(hour => polarPoint(cx, cy, hourR, minuteToAngle(hour * 60)));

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
            {labels.map(({ slice, mode, iconPoint, calloutPoint, fill }) => {
              const iconOrigin = iconOverlayOrigin(iconPoint, SLICE_ICON_SIZE);
              const titleOrigin = iconOverlayOrigin(mode === 'callout' ? calloutPoint : iconPoint, SLICE_ICON_SIZE);
              const ink = sliceLabelInk(fill);
              const focused = slice.id === focusedId;
              const nearFocus = focused || slice.id === neighbors.prev?.id || slice.id === neighbors.next?.id;
              const showTitle = mode === 'icon-text' || (mode === 'callout' && (camera.mode !== 'focus' || nearFocus));
              const calloutHitsHour = hourPoints.some(point => (
                Math.hypot(calloutPoint.x - point.x, calloutPoint.y - point.y) < 28
              ));
              return (
                <View key={`label-${slice.id}`} pointerEvents="none">
                  <View
                    style={[
                      styles.sliceIcon,
                      { left: iconOrigin.left, top: iconOrigin.top, width: SLICE_ICON_SIZE, height: SLICE_ICON_SIZE },
                    ]}
                  >
                    <ActivityIcon
                      activity={{
                        emojiKey: slice.emojiKey ?? slice.category ?? 'rest',
                        category: (slice.category ?? 'rest') as never,
                      }}
                      size={SLICE_ICON_SIZE}
                      flat
                      color={ink}
                    />
                  </View>
                  {showTitle && !(mode === 'callout' && calloutHitsHour) ? (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.sliceName,
                        {
                          color: mode === 'callout' ? tokens.text.primary : ink,
                          left: mode === 'callout' ? titleOrigin.left - 20 : iconOrigin.left + SLICE_ICON_SIZE + 4,
                          top: mode === 'callout' ? titleOrigin.top : iconOrigin.top,
                          fontWeight: focused ? '700' : '600',
                        },
                      ]}
                    >
                      {slice.name ?? ''}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Animated.View>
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
  sliceName: {
    position: 'absolute',
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 72,
  },
  leader: {
    width: 8,
    height: 1,
  },
});
