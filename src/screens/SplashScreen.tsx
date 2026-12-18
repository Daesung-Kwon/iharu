/**
 * Entry splash. One fade, at most 400ms. Tap skips it.
 * The mark is the launcher symbol only. Reduce Motion shows it immediately.
 */

import React, { useEffect } from 'react';
import { AccessibilityInfo, Image, Pressable, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION, motionDuration } from '../constants/designTokens';

interface SplashScreenProps {
  onFinish: () => void;
}

const SPLASH_MARK = 200;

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
      <Animated.View style={fade}>
        <Image
          source={require('../../assets/splash-icon.png')}
          style={styles.mark}
          resizeMode="contain"
          accessible={false}
        />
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
    width: SPLASH_MARK,
    height: SPLASH_MARK,
  },
});
