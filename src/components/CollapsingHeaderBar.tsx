/**
 * Shared collapsing header. The card sits absolute over the scroll view.
 * Height and padding use the JS driver; opacity and scale use the native
 * driver and stay on separate views.
 *
 * `body` stays put (plan date controls). `accessory` clips away.
 * Today passes its completion percent and 오늘 button through `side`.
 */

import React, { useMemo } from 'react';
import { Animated, LayoutChangeEvent, StyleSheet, View, ViewStyle } from 'react-native';
import { SoftPopColors } from '../constants/theme';
import { useDesignTheme } from '../contexts/ThemeContext';
import {
  COMPACT_TITLE_OPACITY_STOPS,
  LARGE_TITLE_OPACITY_STOPS,
  LARGE_TITLE_SCALE_END,
  SUBTITLE_OPACITY_STOPS,
  stopRanges,
  type CollapseStop,
  type CollapsingHeaderMetrics,
} from '../hooks/collapsingHeader';

/** Docked header (v1.3). No card shadow. */
export const HEADER_ELEVATION = 0;

type CollapsingHeaderBarProps = {
  metrics: CollapsingHeaderMetrics;
  /** Card height at rest. May be a hair taller than the estimate once content is measured. */
  expandedHeight: number;
  accessoryHeight: number;
  shadow: ViewStyle;
  heightProgress: Animated.Value;
  motionProgress: Animated.AnimatedInterpolation<number>;
  compactActive: boolean;
  faded: boolean;
  large: React.ReactNode;
  compact?: React.ReactNode;
  /** Keep the large slot fully visible. Settings fades the whole bar instead. */
  pinTitle?: boolean;
  /** Flat opaque bar in the canvas color: no radius, border, surface fill or shadow. Settings uses it. */
  flat?: boolean;
  /**
   * Trailing controls. Receives the compact-title opacity so a percent can
   * fade in while a button stays opaque.
   */
  side?: (compactOpacity: Animated.AnimatedInterpolation<number>) => React.ReactNode;
  /** Stays full size while the title collapses. Plan's date row. */
  body?: React.ReactNode;
  accessory?: React.ReactNode;
  accessoryStops?: readonly CollapseStop[];
  onAccessoryLayout?: (height: number) => void;
  onBarLayout?: (height: number) => void;
  /**
   * Centers the card in a column of this width. The bar background stays
   * full bleed. Used when the screen body is the 720pt column.
   */
  columnMaxWidth?: number;
  testID?: string;
};

function iosCardShadow(shadow: ViewStyle): ViewStyle {
  return {
    shadowColor: shadow.shadowColor,
    shadowOffset: shadow.shadowOffset,
    shadowOpacity: shadow.shadowOpacity,
    shadowRadius: shadow.shadowRadius,
    elevation: 0,
  };
}

export default function CollapsingHeaderBar({
  metrics,
  expandedHeight,
  accessoryHeight,
  shadow,
  heightProgress,
  motionProgress,
  compactActive,
  faded,
  large,
  compact,
  pinTitle = false,
  flat = false,
  side,
  body,
  accessory,
  accessoryStops = SUBTITLE_OPACITY_STOPS,
  onAccessoryLayout,
  onBarLayout,
  columnMaxWidth,
  testID = 'collapsing-header',
}: CollapsingHeaderBarProps) {
  const { tokens } = useDesignTheme();
  const cardHeight = useMemo(
    () => heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [expandedHeight, metrics.compactHeight],
      extrapolate: 'clamp',
    }),
    [heightProgress, expandedHeight, metrics.compactHeight],
  );
  const barHeight = useMemo(
    () => heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [
        metrics.insetTop + expandedHeight,
        metrics.insetTop + metrics.compactHeight,
      ],
      extrapolate: 'clamp',
    }),
    [heightProgress, metrics.insetTop, expandedHeight, metrics.compactHeight],
  );
  const paddingTop = useMemo(
    () => heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [metrics.paddingTop, metrics.compactPaddingVertical],
      extrapolate: 'clamp',
    }),
    [heightProgress, metrics.paddingTop, metrics.compactPaddingVertical],
  );
  const paddingBottom = useMemo(
    () => heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [metrics.paddingBottom, metrics.compactPaddingVertical],
      extrapolate: 'clamp',
    }),
    [heightProgress, metrics.paddingBottom, metrics.compactPaddingVertical],
  );
  const accessoryClip = useMemo(
    () => heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [accessoryHeight, 0],
      extrapolate: 'clamp',
    }),
    [heightProgress, accessoryHeight],
  );
  const largeOpacity = useMemo(
    () => motionProgress.interpolate({ ...stopRanges(LARGE_TITLE_OPACITY_STOPS), extrapolate: 'clamp' }),
    [motionProgress],
  );
  const largeScale = useMemo(
    () => motionProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [1, LARGE_TITLE_SCALE_END],
      extrapolate: 'clamp',
    }),
    [motionProgress],
  );
  const compactOpacity = useMemo(
    () => motionProgress.interpolate({ ...stopRanges(COMPACT_TITLE_OPACITY_STOPS), extrapolate: 'clamp' }),
    [motionProgress],
  );
  const accessoryOpacity = useMemo(
    () => motionProgress.interpolate({ ...stopRanges(accessoryStops), extrapolate: 'clamp' }),
    [motionProgress, accessoryStops],
  );

  const handleAccessoryLayout = (event: LayoutChangeEvent) => {
    onAccessoryLayout?.(event.nativeEvent.layout.height);
  };

  return (
    <Animated.View
      testID={testID}
      collapsable={false}
      onLayout={(event) => onBarLayout?.(event.nativeEvent.layout.height)}
      style={[
        styles.bar,
        {
          height: barHeight,
          zIndex: 2,
          elevation: HEADER_ELEVATION,
          shadowColor: 'transparent',
          backgroundColor: tokens.bg.canvas,
        },
      ]}
    >
      <View
        style={columnMaxWidth != null ? [styles.columnSlot, { maxWidth: columnMaxWidth }] : undefined}
      >
      <Animated.View
        style={[
          styles.card,
          flat ? null : iosCardShadow(shadow),
          {
            height: cardHeight,
            marginTop: metrics.insetTop,
            marginHorizontal: metrics.insetHorizontal,
            paddingTop,
            paddingBottom,
            paddingHorizontal: metrics.paddingHorizontal,
            borderRadius: flat ? 0 : metrics.radius,
            borderWidth: flat ? 0 : metrics.borderWidth,
            backgroundColor: flat ? tokens.bg.canvas : tokens.bg.surface,
            borderColor: flat ? 'transparent' : tokens.border.subtle,
          },
        ]}
      >
        <View style={styles.column}>
          <View style={styles.row}>
            <View style={styles.titleSlot}>
              <Animated.View
                pointerEvents="none"
                accessibilityElementsHidden={pinTitle ? false : compactActive}
                importantForAccessibility={pinTitle || !compactActive ? 'yes' : 'no-hide-descendants'}
                style={[styles.fill, pinTitle ? null : { opacity: largeOpacity, transform: [{ scale: largeScale }] }]}
              >
                {large}
              </Animated.View>
              {compact ? (
                <Animated.View
                  pointerEvents="none"
                  accessibilityElementsHidden={!compactActive}
                  importantForAccessibility={compactActive ? 'yes' : 'no-hide-descendants'}
                  style={[styles.fill, { opacity: compactOpacity }]}
                >
                  {compact}
                </Animated.View>
              ) : null}
            </View>
            {side ? <View style={styles.side}>{side(compactOpacity)}</View> : null}
          </View>
          {body}
          {accessory ? (
            <Animated.View style={[styles.accessoryClip, { height: accessoryClip }]}>
              <Animated.View
                pointerEvents={faded ? 'none' : 'auto'}
                accessibilityElementsHidden={faded}
                importantForAccessibility={faded ? 'no-hide-descendants' : 'auto'}
                style={{ opacity: accessoryOpacity }}
              >
                <View collapsable={false} onLayout={handleAccessoryLayout}>
                  {accessory}
                </View>
              </Animated.View>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  columnSlot: {
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: SoftPopColors.white,
    borderColor: SoftPopColors.white,
  },
  column: {
    flex: 1,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 0,
  },
  titleSlot: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  side: {
    flexShrink: 0,
    justifyContent: 'center',
    position: 'relative',
  },
  accessoryClip: {
    overflow: 'hidden',
  },
});
