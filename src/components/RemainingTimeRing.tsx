/**
 * One remaining-time ring, drawn inside the leading icon box.
 * Track + remaining arc only. No ticks, labels, or second ring.
 * Hidden from assistive tech: the card's existing labels stay as they are.
 */

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { Activity } from '../types';
import { categoryGlyphColor } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';
import { REMAINING_RING_MOTION_MS, RemainingRingViewModel } from '../utils/remainingRing';
import ActivityIcon from './ActivityIcon';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type VisibleRing = Extract<RemainingRingViewModel, { visible: true }>;

interface RemainingTimeRingProps {
  model: VisibleRing;
  activity: Activity;
}

export default function RemainingTimeRing({ model, activity }: RemainingTimeRingProps) {
  const { tokens } = useDesignTheme();
  const center = model.box / 2;
  const iconColor = categoryGlyphColor(activity.category, tokens);
  return (
    <View
      testID="today-remaining-ring"
      accessibilityElementsHidden
      importantForAccessibility={model.importantForAccessibility}
      style={[styles.slot, { width: model.box, height: model.box }]}
    >
      <Svg width={model.box} height={model.box} style={styles.svg}>
        <G rotation={-90} originX={center} originY={center}>
          <Circle
            cx={center}
            cy={center}
            r={model.radius}
            stroke={model.trackColor}
            strokeWidth={model.stroke}
            fill="none"
          />
          {model.animate ? (
            <AnimatedRemainingArc model={model} center={center} />
          ) : (
            <StaticRemainingArc model={model} center={center} />
          )}
        </G>
      </Svg>
      <ActivityIcon activity={activity} size={model.iconSize} flat color={iconColor} />
    </View>
  );
}

function StaticRemainingArc({
  model,
  center,
}: {
  model: VisibleRing;
  center: number;
}) {
  return (
    <Circle
      cx={center}
      cy={center}
      r={model.radius}
      stroke={model.progressColor}
      strokeWidth={model.stroke}
      fill="none"
      strokeLinecap="butt"
      strokeDasharray={`${model.circumference} ${model.circumference}`}
      strokeDashoffset={model.dashOffset}
    />
  );
}

function AnimatedRemainingArc({
  model,
  center,
}: {
  model: VisibleRing;
  center: number;
}) {
  const fraction = model.fraction;
  const circumference = model.circumference;
  const progress = useSharedValue(fraction);
  useEffect(() => {
    progress.value = withTiming(fraction, {
      duration: REMAINING_RING_MOTION_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [fraction, progress]);

  const animatedProps = useAnimatedProps(() => {
    const shown = Math.min(1, Math.max(0, progress.value));
    return {
      strokeDashoffset: circumference * (1 - shown),
    };
  }, [circumference]);

  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={model.radius}
      stroke={model.progressColor}
      strokeWidth={model.stroke}
      fill="none"
      strokeLinecap="butt"
      strokeDasharray={`${model.circumference} ${model.circumference}`}
      animatedProps={animatedProps}
    />
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  svg: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
