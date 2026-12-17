/**
 * Today’s sticky header. Thin wrapper over CollapsingHeaderBar: the large
 * title, the compact title, the completion percent, and the 오늘 button.
 */

import React from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Fonts } from '../constants/fonts';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { IhIcon } from './icons/IhIcon';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import CollapsingHeaderBar from './CollapsingHeaderBar';
import {
  TODAY_ACCESSORY_OPACITY_STOPS,
  TODAY_BUTTON_ICON,
  TODAY_BUTTON_LABEL,
  type TodayHeaderMetrics,
} from '../screens/todayHeader';

const systemFont = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

type TodayCollapsingHeaderProps = {
  largeTitle: string;
  compactTitle: string;
  dateLabel: string;
  /** Tablet stacks the date under the title. Phones keep both on one line. */
  stackedDate: boolean;
  largeFontSize: number;
  compactFontSize: number;
  metrics: TodayHeaderMetrics;
  /** Card height at rest. May be a hair taller than the estimate once content is measured. */
  expandedHeight: number;
  /** Week strip, promise, and date picker block at rest. */
  accessoryHeight: number;
  shadow: ViewStyle;
  heightProgress: Animated.Value;
  motionProgress: Animated.AnimatedInterpolation<number>;
  compactActive: boolean;
  faded: boolean;
  showTodayButton: boolean;
  onPressToday?: () => void;
  completionLabel: string | null;
  completionColor: string;
  accessory: React.ReactNode;
  onAccessoryLayout?: (height: number) => void;
  /** Centers the card with the 720pt body column. Omitted on phones. */
  columnMaxWidth?: number;
  testID?: string;
};

function TodayButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      testID="today-header-today"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="오늘로 돌아가기"
      hitSlop={4}
      style={({ pressed }) => [styles.todayButton, pressed && styles.todayButtonPressed]}
    >
      <IhIcon name={TODAY_BUTTON_ICON} size={18} color={SoftPopColors.white} />
      <Text style={styles.todayButtonText}>{TODAY_BUTTON_LABEL}</Text>
    </Pressable>
  );
}

export default function TodayCollapsingHeader({
  largeTitle,
  compactTitle,
  dateLabel,
  stackedDate,
  largeFontSize,
  compactFontSize,
  metrics,
  expandedHeight,
  accessoryHeight,
  shadow,
  heightProgress,
  motionProgress,
  compactActive,
  faded,
  showTodayButton,
  onPressToday,
  completionLabel,
  completionColor,
  accessory,
  onAccessoryLayout,
  columnMaxWidth,
  testID = 'today-header',
}: TodayCollapsingHeaderProps) {
  const titleLine = largeFontSize + 8;
  const compactLine = compactFontSize + 8;

  return (
    <CollapsingHeaderBar
      testID={testID}
      metrics={metrics}
      expandedHeight={expandedHeight}
      accessoryHeight={accessoryHeight}
      shadow={shadow}
      heightProgress={heightProgress}
      motionProgress={motionProgress}
      compactActive={compactActive}
      faded={faded}
      accessoryStops={TODAY_ACCESSORY_OPACITY_STOPS}
      onAccessoryLayout={onAccessoryLayout}
      columnMaxWidth={columnMaxWidth}
      accessory={accessory}
      large={stackedDate ? (
        <View>
          <Text
            testID={`${testID}-title-large`}
            accessibilityRole={compactActive ? undefined : 'header'}
            numberOfLines={1}
            style={[styles.largeTitle, { fontSize: largeFontSize, lineHeight: titleLine }]}
          >
            {largeTitle}
          </Text>
          <Text numberOfLines={1} style={styles.stackedDate}>
            {dateLabel}
          </Text>
        </View>
      ) : (
        <View style={styles.inlineTitles}>
          <Text
            testID={`${testID}-title-large`}
            accessibilityRole={compactActive ? undefined : 'header'}
            numberOfLines={1}
            style={[styles.largeTitle, { fontSize: largeFontSize, lineHeight: titleLine }]}
          >
            {largeTitle}
          </Text>
          <Text numberOfLines={1} style={styles.inlineDate}>
            {dateLabel}
          </Text>
        </View>
      )}
      compact={(
        <Text
          testID={`${testID}-title-compact`}
          accessibilityRole="header"
          numberOfLines={1}
          style={[
            styles.compactTitle,
            {
              fontSize: compactFontSize,
              lineHeight: compactLine,
              paddingRight: completionLabel ? 56 : 0,
            },
          ]}
        >
          {compactTitle}
        </Text>
      )}
      side={(compactOpacity) => (
        <>
          {completionLabel ? (
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden={!compactActive}
              importantForAccessibility={compactActive ? 'yes' : 'no-hide-descendants'}
              style={[
                styles.completionWrap,
                { opacity: compactOpacity, marginRight: showTodayButton ? 8 : 0 },
              ]}
            >
              <Text
                testID={`${testID}-completion`}
                numberOfLines={1}
                accessibilityLabel={`완료율 ${completionLabel}`}
                style={[
                  styles.completion,
                  { color: completionColor, fontSize: compactFontSize, lineHeight: compactLine },
                ]}
              >
                {completionLabel}
              </Text>
            </Animated.View>
          ) : null}
          {showTodayButton && onPressToday ? <TodayButton onPress={onPressToday} /> : null}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  inlineTitles: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  largeTitle: {
    color: SoftPopColors.text,
    fontFamily: Fonts.jua,
    fontWeight: '700',
    flexShrink: 0,
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
  inlineDate: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
    fontFamily: systemFont,
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
  stackedDate: {
    marginTop: 8,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.textSecondary,
    fontFamily: systemFont,
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
  compactTitle: {
    color: SoftPopColors.text,
    fontFamily: Fonts.jua,
    fontWeight: '700',
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
  completionWrap: {
    position: 'absolute',
    right: '100%',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  completion: {
    fontFamily: Fonts.jua,
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
    marginLeft: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: BrandAccent.strong,
  },
  todayButtonPressed: {
    opacity: 0.88,
  },
  todayButtonText: {
    color: SoftPopColors.white,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    fontFamily: systemFont,
    ...(Platform.OS === 'android' && { includeFontPadding: false }),
  },
});
