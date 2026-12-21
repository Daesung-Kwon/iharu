/**
 * CelebrationModal
 * Shown once when every activity for the day is done.
 * The hero is 하루 해님 (cheer). No emoji, no star ring.
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, Animated, Easing, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { CELEBRATION_COPY, CELEBRATION_MASCOT_SIZE } from '../constants/celebration';
import { Fonts } from '../constants/fonts';
import { HaruSun } from './icons/HaruSun';
import ModalBackdrop from './ModalBackdrop';
import { MODAL_SUPPORTED_ORIENTATIONS, modalStyles } from '../constants/modalStyle';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useDesignTheme } from '../contexts/ThemeContext';

interface CelebrationModalProps {
  visible: boolean;
  onClose: () => void;
}

const systemFont = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

/** Three beats inside the 400ms i하루 motion cap. No spring, no repeat. */
const BEAT = {
  sun: { delay: 0, duration: 240 },
  ring: { delay: 80, duration: 320 },
  title: { delay: 160, duration: 180 },
  message: { delay: 190, duration: 180 },
  sub: { delay: 220, duration: 180 },
  button: { delay: 220, duration: 180 },
} as const;
const SUN_FROM_SCALE = 0.92;
const RING_SIZE = CELEBRATION_MASCOT_SIZE; // 120
const RING_FROM_SCALE = 0.8;
const RING_TO_SCALE = 1.3;
const RING_PEAK_OPACITY = 0.6;
const COPY_RISE = 4;
const ENTER_EASING = Easing.out(Easing.cubic);

const riseStyle = (v: Animated.Value) => ({
  opacity: v,
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [COPY_RISE, 0] }) }],
});

export default function CelebrationModal({ visible, onClose }: CelebrationModalProps) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { tokens } = useDesignTheme();
  const dialogOpacity = useRef(new Animated.Value(0)).current;
  const sunOpacity = useRef(new Animated.Value(0)).current;
  const sunScale = useRef(new Animated.Value(SUN_FROM_SCALE)).current;
  const ringProgress = useRef(new Animated.Value(0)).current;
  const titleIn = useRef(new Animated.Value(0)).current;
  const messageIn = useRef(new Animated.Value(0)).current;
  const subIn = useRef(new Animated.Value(0)).current;
  const buttonIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const all = [dialogOpacity, sunOpacity, sunScale, ringProgress, titleIn, messageIn, subIn, buttonIn];
    const showFinal = () => {
      dialogOpacity.setValue(1);
      sunOpacity.setValue(1);
      sunScale.setValue(1);
      ringProgress.setValue(1); // 링은 progress 1에서 opacity 0
      [titleIn, messageIn, subIn, buttonIn].forEach(v => v.setValue(1));
    };
    const hideAll = () => {
      dialogOpacity.setValue(0);
      sunOpacity.setValue(0);
      sunScale.setValue(SUN_FROM_SCALE);
      ringProgress.setValue(0);
      [titleIn, messageIn, subIn, buttonIn].forEach(v => v.setValue(0));
    };

    if (!visible) {
      hideAll();
      return;
    }
    if (reduceMotion) {
      showFinal();
      return;
    }

    hideAll();
    const timing = (value: Animated.Value, toValue: number, delay: number, duration: number) =>
      Animated.timing(value, { toValue, delay, duration, easing: ENTER_EASING, useNativeDriver: true });

    const sequence = Animated.parallel([
      timing(dialogOpacity, 1, 0, 300),
      timing(sunOpacity, 1, BEAT.sun.delay, BEAT.sun.duration),
      timing(sunScale, 1, BEAT.sun.delay, BEAT.sun.duration),
      timing(ringProgress, 1, BEAT.ring.delay, BEAT.ring.duration),
      timing(titleIn, 1, BEAT.title.delay, BEAT.title.duration),
      timing(messageIn, 1, BEAT.message.delay, BEAT.message.duration),
      timing(subIn, 1, BEAT.sub.delay, BEAT.sub.duration),
      timing(buttonIn, 1, BEAT.button.delay, BEAT.button.duration),
    ]);
    sequence.start();

    return () => {
      sequence.stop();
      all.forEach(v => v.stopAnimation());
    };
  }, [visible, reduceMotion, dialogOpacity, sunOpacity, sunScale, ringProgress, titleIn, messageIn, subIn, buttonIn]);

  return (
    <Modal
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={modalStyles.dialogOverlay}>
        <ModalBackdrop onPress={onClose} />
        <Animated.View style={[modalStyles.dialog, styles.modalContainer, { opacity: dialogOpacity }]}>
          <View style={styles.sunWrap}>
            <Animated.View
              pointerEvents="none"
              accessible={false}
              style={[
                styles.ring,
                { borderColor: tokens.text.primary },
                {
                  opacity: ringProgress.interpolate({
                    inputRange: [0, 0.15, 1],
                    outputRange: [0, RING_PEAK_OPACITY, 0],
                  }),
                  transform: [{
                    scale: ringProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [RING_FROM_SCALE, RING_TO_SCALE],
                    }),
                  }],
                },
              ]}
            />
            <Animated.View style={{ opacity: sunOpacity, transform: [{ scale: sunScale }] }}>
              <HaruSun mood="cheer" size={CELEBRATION_MASCOT_SIZE} />
            </Animated.View>
          </View>

          <Animated.Text style={[styles.title, riseStyle(titleIn)]}>{CELEBRATION_COPY.title}</Animated.Text>
          <Animated.Text style={[styles.message, riseStyle(messageIn)]}>{CELEBRATION_COPY.message}</Animated.Text>
          <Animated.Text style={[styles.subMessage, riseStyle(subIn)]}>{CELEBRATION_COPY.sub}</Animated.Text>

          <Animated.View style={riseStyle(buttonIn)}>
            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                Platform.OS === 'android' && {
                  marginBottom: Math.max(insets.bottom, 16),
                },
              ]}
              onPress={onClose}
            >
              <Text style={styles.buttonText}>{CELEBRATION_COPY.confirm}</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    paddingTop: 28,
    paddingBottom: 32,
    paddingHorizontal: 28,
    alignItems: 'center',
    maxWidth: 400,
  },
  sunWrap: {
    width: CELEBRATION_MASCOT_SIZE,
    height: CELEBRATION_MASCOT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
  },
  title: {
    fontSize: 28,
    color: SoftPopColors.text,
    textAlign: 'center',
    lineHeight: 36,
    fontFamily: Fonts.jua,
    marginTop: 4,
  },
  message: {
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
    color: SoftPopColors.text,
    marginTop: 12,
    textAlign: 'center',
    fontFamily: systemFont,
  },
  subMessage: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    fontFamily: systemFont,
    marginTop: 8,
    marginBottom: 28,
  },
  button: {
    backgroundColor: BrandAccent.strong,
    height: 48,
    paddingHorizontal: 40,
    borderRadius: 999,
    minWidth: 140,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2D3436',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 16,
    elevation: 0,
  },
  buttonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 24,
    color: SoftPopColors.white,
    textAlign: 'center',
    fontFamily: systemFont,
  },
});
