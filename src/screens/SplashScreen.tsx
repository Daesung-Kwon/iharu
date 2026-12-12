/**
 * Entry splash. One fade, at most 400ms. Tap skips it.
 * Reduce Motion shows the mark immediately.
 */

import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION, motionDuration } from '../constants/designTokens';
import { DEFAULT_THEME } from '../constants/designTokens';

interface SplashScreenProps {
  onFinish: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      onFinish();
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      const duration = motionDuration(MOTION.enterFadeMs, reduce);
      if (duration === 0) {
        opacity.value = 1;
        done();
        return;
      }
      opacity.value = withTiming(1, { duration, easing: Easing.out(Easing.cubic) }, finishedNow => {
        if (finishedNow) runOnJS(done)();
      });
      timer = setTimeout(done, duration);
    }).catch(() => {
      opacity.value = 1;
      done();
    });

    return () => {
      finished = true;
      if (timer) clearTimeout(timer);
    };
  }, [onFinish, opacity]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Pressable
      style={styles.container}
      onPress={onFinish}
      accessibilityRole="button"
      accessibilityLabel="시작 화면 건너뛰기"
    >
      <Animated.View style={[styles.mark, fade]}>
        <View style={styles.sun} />
        <Text style={styles.title}>i하루</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFBF2',
    zIndex: 9999,
  },
  mark: {
    alignItems: 'center',
  },
  sun: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: DEFAULT_THEME.text.primary,
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: DEFAULT_THEME.text.primary,
  },
});
