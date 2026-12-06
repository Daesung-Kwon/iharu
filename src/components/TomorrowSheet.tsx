/**
 * Three big cards for tomorrow. Tap one to place it after the previous item.
 * "내일 준비 끝" seals the day. No typing on this sheet.
 * Sized to sit on one iPhone SE screen (375 x 667) without a scroll.
 */
import React, { useRef, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, useWindowDimensions, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import type { Activity } from '../types';
import ActivityIcon from './ActivityIcon';
import ModalBackdrop, { sheetFrameStyle } from './ModalBackdrop';
import { modalStyles } from '../constants/modalStyle';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  REWARD_COPY,
  canFinishTomorrow,
  formatRateBadge,
} from '../utils/tomorrowPlan';

/**
 * Link blue for this sheet only. SoftPopColors.link (#2196F3) is 3.12:1 on
 * the white sheet. #1565C0 is 5.75:1 on white and 5.49:1 on #FFF9F0.
 */
const SHEET_LINK = '#1565C0';

type PlacedItem = { activityId?: string; activity?: { id: string } };

type Props = {
  visible: boolean;
  activities: Activity[];
  rate: number;
  items: PlacedItem[];
  onClose: () => void;
  onPlace: (activity: Activity) => boolean;
  onSeal: () => Promise<boolean>;
  onChangeTime: () => void;
  onCreateActivity: () => void;
  catalogReady: boolean;
};

const SHORT_SCREEN = 700;

export default function TomorrowSheet({
  visible,
  activities,
  rate,
  items,
  onClose,
  onPlace,
  onSeal,
  onChangeTime,
  onCreateActivity,
  catalogReady,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [note, setNote] = useState('');
  const [sealing, setSealing] = useState(false);
  // seal() may show the OS notification dialog and only resolves after it.
  // A ref blocks a second tap before React re-renders the disabled button.
  const sealingRef = useRef(false);
  const compact = height <= SHORT_SCREEN;
  const canSeal = canFinishTomorrow(items.length) && !sealing;
  const showCreate = catalogReady && activities.length < 3;

  const place = (activity: Activity) => {
    const ok = onPlace(activity);
    setNote(ok ? '' : REWARD_COPY.dayFull);
  };

  const finish = () => {
    if (!canFinishTomorrow(items.length) || sealingRef.current) return;
    sealingRef.current = true;
    setSealing(true);
    setNote('');
    onSeal()
      .then(ok => { if (!ok) setNote(REWARD_COPY.sealFailed); })
      .catch(() => { setNote(REWARD_COPY.sealFailed); })
      .finally(() => {
        sealingRef.current = false;
        setSealing(false);
      });
  };
  const requestClose = () => {
    if (sealingRef.current) return;
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={requestClose}
    >
      <View style={modalStyles.sheetOverlay}>
        <ModalBackdrop onPress={requestClose} />
        <View
          testID="tomorrow-sheet"
          style={[sheetFrameStyle(insets.bottom), styles.sheet, { maxHeight: height - insets.top - 8 }]}
        >
          <View style={styles.headerRow}>
            <Text style={modalStyles.title}>{REWARD_COPY.tomorrowCard}</Text>
            <Pressable
              onPress={requestClose}
              disabled={sealing}
              style={({ pressed }) => [modalStyles.closeButton, pressed && !reduceMotion && modalStyles.closeButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel={REWARD_COPY.close}
            >
              <MaterialIcons name="close" size={24} color={SoftPopColors.text} />
            </Pressable>
          </View>

          <View style={styles.cards}>
            {activities.slice(0, 3).map((activity, index) => {
              const count = items.filter(item => (item.activityId ?? item.activity?.id) === activity.id).length;
              return (
                <Pressable
                  key={activity.id}
                  testID={`tomorrow-card-${index}`}
                  onPress={() => place(activity)}
                  accessibilityRole="button"
                  accessibilityLabel={count > 0
                    ? `${activity.name}, ${formatRateBadge(rate)}, ${count}개 넣음`
                    : `${activity.name}, ${formatRateBadge(rate)}`}
                  style={({ pressed }) => [
                    styles.card,
                    { minHeight: compact ? 72 : 96 },
                    pressed && !reduceMotion && styles.cardPressed,
                  ]}
                >
                  <ActivityIcon activity={activity} size={compact ? 40 : 48} />
                  <View style={styles.cardText}>
                    <Text style={styles.cardName} numberOfLines={1}>{activity.name}</Text>
                    {count > 0 ? <Text style={styles.cardCount}>{count}개 넣음</Text> : null}
                  </View>
                  <Text style={styles.rate}>{formatRateBadge(rate)}</Text>
                </Pressable>
              );
            })}
          </View>

          {showCreate ? (
            <Pressable
              onPress={onCreateActivity}
              style={styles.link}
              accessibilityRole="button"
              accessibilityLabel={REWARD_COPY.createActivity}
            >
              <Text style={styles.linkText}>{REWARD_COPY.createActivity}</Text>
            </Pressable>
          ) : null}

          {note ? <Text style={styles.note}>{note}</Text> : null}
          {!canFinishTomorrow(items.length) ? (
            <Text style={styles.hint}>{REWARD_COPY.needTwo}</Text>
          ) : null}

          <Pressable
            testID="tomorrow-seal"
            onPress={finish}
            disabled={!canSeal}
            accessibilityRole="button"
            accessibilityLabel={REWARD_COPY.seal}
            accessibilityState={{ disabled: !canSeal }}
            style={({ pressed }) => [
              styles.seal,
              !canSeal && styles.sealOff,
              pressed && canSeal && !reduceMotion && styles.cardPressed,
            ]}
          >
            <Text style={styles.sealText}>{REWARD_COPY.seal}</Text>
          </Pressable>

          <Pressable
            onPress={onChangeTime}
            style={styles.link}
            accessibilityRole="button"
            accessibilityLabel={REWARD_COPY.changeTime}
          >
            <Text style={styles.linkText}>{REWARD_COPY.changeTime}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MIN_TOUCH_TARGET,
  },
  cards: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: SoftPopColors.background,
    minHeight: MIN_TOUCH_TARGET,
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardText: {
    flex: 1,
    minWidth: 0,
  },
  cardName: {
    fontFamily: Fonts.jua,
    fontSize: 20,
    lineHeight: 26,
    color: SoftPopColors.text,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  cardCount: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
  },
  rate: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
    fontWeight: Platform.OS === 'android' ? 'normal' : '600',
  },
  hint: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: BrandAccent.text,
    textAlign: 'center',
  },
  seal: {
    minHeight: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandAccent.strong,
    paddingHorizontal: 16,
  },
  sealOff: {
    opacity: 0.4,
  },
  sealText: {
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.white,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
  link: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: Fonts.jua,
    fontSize: 15,
    lineHeight: 20,
    color: SHEET_LINK,
  },
});
