/**
 * Three big cards for tomorrow. Tap one to place it after the previous item.
 * Tap it again to take it back. "다른 활동" opens the full list in this same
 * sheet (tap only, no typing). "내일 준비 끝" seals the day.
 * The suggestion view sits on one iPhone SE screen (375 x 667) without a scroll.
 * On the list, only the activity list scrolls.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UiIcon } from './icons/UiIcon';
import type { Activity } from '../types';
import ActivityIcon from './ActivityIcon';
import { categoryBarColor } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';
import ModalBackdrop, { sheetFrameStyle } from './ModalBackdrop';
import { MODAL_SUPPORTED_ORIENTATIONS, modalStyles } from '../constants/modalStyle';
import { BrandAccent, SealButtonColors, SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { playCompleteFeedback } from '../utils/feedback';
import {
  REWARD_COPY,
  canFinishTomorrow,
  formatRateBadge,
  placedChipLabel,
  placedProgressCopy,
  sealedReadSummary,
  showCountingCapHelper,
  showSealControl,
  tomorrowSheetBody,
} from '../utils/tomorrowPlan';
import {
  distinctActivityIds,
  SHEET_CAP_HINT,
  SHEET_ITEM_CAP,
  SHEET_OTHER_ACTIVITY,
  otherActivityEnabled,
  sheetPlaceAction,
} from '../utils/planAhead';

/**
 * Link blue for this sheet only. SoftPopColors.link (#2196F3) is 3.12:1 on
 * the white sheet. #1565C0 is 5.75:1 on white and 5.49:1 on the warm cream background.
 */
const SHEET_LINK = '#1565C0';

/** Hold time to seal when neither Reduce Motion nor a screen reader is on. */
const HOLD_TO_SEAL_MS = 600;
/** White veil over the ink seal button while the hold fills. Label stays above 4.5:1. */
const SEAL_GAUGE_FILL = 'rgba(255,255,255,0.36)';
const SEAL_HOLD_LABEL = '꾹 눌러 준비 끝';
const SEAL_HOLD_HINT = '꾹 누르면 도장이 찍혀요';
const SEAL_HOLD_HINT_MS = 1800;

type PlacedItem = {
  id?: string;
  activityId?: string;
  activity?: { id: string; name?: string; emojiKey?: string };
};

type Props = {
  visible: boolean;
  /** Up to three suggestion cards, most-used first. */
  activities: Activity[];
  /** Full visible set, already in orderByUsage order. */
  allActivities: Activity[];
  rate: number;
  items: PlacedItem[];
  onClose: () => void;
  /** `date-rolled` means the screen already toasted and closed the sheet. */
  onPlace: (activity: Activity) => boolean | 'date-rolled';
  onRemove: (activity: Activity) => void;
  /** Long-press on a placed chip or card. Edits that item's time only. */
  onEditTime: (activityId: string) => void;
  onSeal: () => Promise<boolean | 'date-rolled'>;
  onCreateActivity: () => void;
  catalogReady: boolean;
  /** Target date is already sealed. The sheet opens read-only until 다시 고치기. */
  sealed?: boolean;
  /** Render inside the screen's single host Modal. No second dialog window. */
  embedded?: boolean;
  /** Latest Android BACK handler, including list-mode. */
  onBindRequestClose?: (handler: () => void) => void;
  /** Chip to tint after a time save. Color only, no motion. */
  highlightId?: string | null;
  /** False while the time sheet covers this one. Keeps scroll, skips the announcement. */
  focused?: boolean;
};

const SHORT_SCREEN = 700;

function isPlaced(items: PlacedItem[], activityId: string): boolean {
  return items.some(item => (item.activityId ?? item.activity?.id) === activityId);
}

export default function TomorrowSheet({
  visible,
  activities,
  allActivities,
  rate,
  items,
  onClose,
  onPlace,
  onRemove,
  onEditTime,
  onSeal,
  onCreateActivity,
  catalogReady,
  sealed = false,
  embedded = false,
  onBindRequestClose,
  highlightId = null,
  focused = true,
}: Props) {
  const { tokens } = useDesignTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [note, setNote] = useState('');
  const [sealing, setSealing] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [reedit, setReedit] = useState(false);
  // seal() may show the OS notification dialog and only resolves after it.
  // A ref blocks a second tap before React re-renders the disabled button.
  const sealingRef = useRef(false);
  const titleRef = useRef<Text>(null);
  const listModeRef = useRef(false);
  const compact = height <= SHORT_SCREEN;
  const distinctIds = distinctActivityIds(items);
  const sealedSummary = sealed && !reedit;
  const body = tomorrowSheetBody({
    catalogCount: allActivities.length,
    catalogReady,
    sealed,
    reedit,
  });
  listModeRef.current = listMode;
  const allowSeal = showSealControl(sealed);
  const canSeal = allowSeal && canFinishTomorrow(distinctIds.length) && !sealing;
  const atCap = distinctIds.length >= SHEET_ITEM_CAP;
  const otherEnabled = otherActivityEnabled(distinctIds.length);
  const catalog = new Map<string, Activity>();
  for (const activity of [...allActivities, ...activities]) {
    if (!catalog.has(activity.id)) catalog.set(activity.id, activity);
  }
  const placedChips = distinctIds.flatMap(id => {
    const known = catalog.get(id);
    const fromItem = items.find(item => (item.activityId ?? item.activity?.id) === id)?.activity;
    const activity = known ?? (fromItem?.name ? {
      id,
      name: fromItem.name,
      emojiKey: fromItem.emojiKey ?? 'pin',
      colorKey: 'yellow',
      durationMinutes: 30,
      category: 'play',
      isDefault: false,
      createdAt: '',
      updatedAt: '',
    } satisfies Activity : null);
    return activity ? [activity] : [];
  });
  const sheetMax = Math.max(320, height - insets.top - 8);
  const outsideList = (compact ? 120 : 136) + (atCap ? 28 : 0);
  const listMaxHeight = Math.max(96, sheetMax - outsideList);

  useEffect(() => {
    if (!visible) {
      setListMode(false);
      setReedit(false);
      setNote('');
    }
  }, [visible]);

  const place = (activity: Activity) => {
    const action = sheetPlaceAction(items, activity.id);
    if (action === 'blocked') return;
    if (action === 'remove') {
      setNote('');
      onRemove(activity);
      return;
    }
    const placed = onPlace(activity);
    if (placed === 'date-rolled') return;
    setNote(placed ? '' : REWARD_COPY.dayFull);
    if (placed) setListMode(false);
  };

  const finish = () => {
    if (!canFinishTomorrow(distinctIds.length) || sealingRef.current) return;
    sealingRef.current = true;
    setSealing(true);
    setNote('');
    onSeal()
      .then(ok => {
        if (ok === 'date-rolled' || ok) return;
        setNote(REWARD_COPY.sealFailed);
      })
      .catch(() => { setNote(REWARD_COPY.sealFailed); })
      .finally(() => {
        sealingRef.current = false;
        setSealing(false);
      });
  };
  // VoiceOver / TalkBack. Starts as true so the button stays a single tap
  // until the OS answers; a screen reader user never meets the hold.
  const [screenReader, setScreenReader] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled().then(v => { if (alive) setScreenReader(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => { alive = false; sub.remove(); };
  }, []);
  const holdToSeal = !reduceMotion && !screenReader;

  const sealGauge = useRef(new Animated.Value(0)).current;
  const sealHoldAnim = useRef<Animated.CompositeAnimation | null>(null);
  // True once this hold reached the end, so the release that follows does not seal again.
  const sealHoldDone = useRef(false);
  // Set on a completed hold; the matching onPress (release) is swallowed once.
  const sealHoldSwallowPress = useRef(false);

  const resetSealHold = useCallback(() => {
    sealHoldAnim.current?.stop();
    sealHoldAnim.current = null;
    sealGauge.stopAnimation();
    sealGauge.setValue(0);
  }, [sealGauge]);

  const startSealHold = () => {
    clearSealHoldHint();
    if (!holdToSeal || !canSeal || sealingRef.current) return;
    resetSealHold();
    sealHoldDone.current = false;
    const anim = Animated.timing(sealGauge, {
      toValue: 1,
      duration: HOLD_TO_SEAL_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    sealHoldAnim.current = anim;
    anim.start(({ finished }) => {
      if (!finished || sealHoldDone.current) return;
      sealHoldDone.current = true;
      sealHoldSwallowPress.current = true;
      playCompleteFeedback('light');
      clearSealHoldHint();
      finish();
    });
  };

  const endSealHold = () => {
    if (!holdToSeal) return;
    // Early release in hold mode: tell the user to keep pressing.
    const earlyRelease = !sealHoldDone.current && canSeal && !sealingRef.current;
    resetSealHold();
    if (earlyRelease) showSealHoldHint();
  };

  const pressSeal = () => {
    if (sealHoldSwallowPress.current) {
      sealHoldSwallowPress.current = false;
      return;
    }
    // Hold mode: a short tap does nothing. Tap mode (Reduce Motion or screen reader): seal.
    if (holdToSeal) return;
    finish();
  };

  const [sealHoldHint, setSealHoldHint] = useState(false);
  const sealHoldHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSealHoldHint = useCallback(() => {
    if (sealHoldHintTimer.current != null) {
      clearTimeout(sealHoldHintTimer.current);
      sealHoldHintTimer.current = null;
    }
    setSealHoldHint(false);
  }, []);

  const showSealHoldHint = () => {
    if (sealHoldHintTimer.current != null) clearTimeout(sealHoldHintTimer.current);
    setSealHoldHint(true);
    sealHoldHintTimer.current = setTimeout(() => {
      sealHoldHintTimer.current = null;
      setSealHoldHint(false);
    }, SEAL_HOLD_HINT_MS);
  };

  // Sheet closed, hold mode turned off, or unmount: stop and clear the gauge.
  useEffect(() => {
    if (!visible || !holdToSeal) {
      resetSealHold();
      sealHoldDone.current = false;
      sealHoldSwallowPress.current = false;
      clearSealHoldHint();
    }
  }, [visible, holdToSeal, resetSealHold, clearSealHoldHint]);
  useEffect(() => () => {
    sealHoldAnim.current?.stop();
    if (sealHoldHintTimer.current != null) clearTimeout(sealHoldHintTimer.current);
  }, []);

  const requestClose = () => {
    if (sealingRef.current) return;
    onClose();
  };
  const onModalClose = () => {
    if (sealingRef.current) return;
    if (listModeRef.current) {
      setListMode(false);
      setNote('');
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!visible || !focused) return;
    const title = sealedSummary
      ? sealedReadSummary(distinctIds.length)
      : listMode
        ? SHEET_OTHER_ACTIVITY
        : REWARD_COPY.tomorrowCard;
    const frame = requestAnimationFrame(() => {
      const node = findNodeHandle(titleRef.current);
      if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
      AccessibilityInfo.announceForAccessibility(title);
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, focused, listMode, sealedSummary, distinctIds.length]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 18 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < 48 || sealingRef.current) return;
      if (listModeRef.current) {
        setListMode(false);
        setNote('');
        return;
      }
      onClose();
    },
  })).current;

  const capLine = atCap ? (
    <Text testID="tomorrow-cap-hint" style={styles.hint}>{SHEET_CAP_HINT}</Text>
  ) : null;
  const capHelper = showCountingCapHelper(distinctIds.length) ? (
    <Text testID="tomorrow-allowance-cap" style={styles.capHelper}>{REWARD_COPY.countingCap}</Text>
  ) : null;

  onBindRequestClose?.(onModalClose);

  const frame = (
      <View style={modalStyles.sheetOverlay}>
        <ModalBackdrop onPress={requestClose} />
        <View
          testID="tomorrow-sheet"
          style={[sheetFrameStyle(insets.bottom), styles.sheet, { maxHeight: sheetMax }]}
        >
          <View style={styles.headerRow} {...pan.panHandlers} testID="tomorrow-sheet-header">
            {listMode ? (
              <Pressable
                testID="tomorrow-activity-back"
                onPress={() => { setListMode(false); setNote(''); }}
                disabled={sealing}
                accessibilityRole="button"
                accessibilityLabel="뒤로"
                style={({ pressed }) => [styles.back, pressed && !reduceMotion && styles.cardPressed]}
              >
                <UiIcon name="arrow-back" size={24} color={SoftPopColors.text} />
              </Pressable>
            ) : null}
            <Text
              ref={titleRef}
              testID={sealedSummary ? 'tomorrow-sealed-summary' : 'tomorrow-sheet-title'}
              accessibilityRole="header"
              style={[modalStyles.title, styles.title]}
              numberOfLines={1}
            >
              {sealedSummary
                ? sealedReadSummary(distinctIds.length)
                : listMode
                  ? SHEET_OTHER_ACTIVITY
                  : REWARD_COPY.tomorrowCard}
            </Text>
            <Pressable
              onPress={requestClose}
              disabled={sealing}
              style={({ pressed }) => [modalStyles.closeButton, pressed && !reduceMotion && modalStyles.closeButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel={REWARD_COPY.close}
            >
              <UiIcon name="close" size={24} color={SoftPopColors.text} />
            </Pressable>
          </View>

          {body === 'empty' ? (
            <View testID="tomorrow-empty">
              <Text testID="tomorrow-empty-message" style={styles.emptyMessage}>{REWARD_COPY.emptyActivities}</Text>
              <Pressable
                testID="tomorrow-empty-create"
                onPress={onCreateActivity}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.createActivity}
                style={({ pressed }) => [styles.seal, pressed && !reduceMotion && styles.cardPressed]}
              >
                <Text style={styles.sealText}>{REWARD_COPY.createActivity}</Text>
              </Pressable>
            </View>
          ) : sealedSummary ? (
            <>
              {placedChips.length > 0 ? (
                <View style={styles.chipRow}>
                  {placedChips.map(activity => (
                    <View
                      key={activity.id}
                      testID={`tomorrow-placed-${activity.id}`}
                      accessibilityLabel={activity.name}
                      style={styles.chip}
                    >
                      <ActivityIcon activity={activity} size={28}
                      flat={!tokens.tintCards}
                      color={tokens.id === 'kids' ? undefined : '#0F1419'}
                    />
                      <Text style={styles.chipName} numberOfLines={1}>{activity.name}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {capHelper}
              <Pressable
                testID="tomorrow-close"
                onPress={requestClose}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.close}
                style={({ pressed }) => [
                  styles.seal,
                  styles.closeButton,
                  pressed && !reduceMotion && styles.cardPressed,
                ]}
              >
                <Text style={styles.sealText}>{REWARD_COPY.close}</Text>
              </Pressable>
              <Pressable
                testID="tomorrow-reedit"
                onPress={() => setReedit(true)}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.reedit}
                style={styles.link}
              >
                <Text style={styles.linkText}>{REWARD_COPY.reedit}</Text>
              </Pressable>
            </>
          ) : listMode ? (
            <>
              {capLine}
              {note ? <Text style={styles.note}>{note}</Text> : null}
              <ScrollView
                testID="tomorrow-activity-list"
                style={[styles.list, { maxHeight: listMaxHeight }]}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                bounces={false}
              >
                {allActivities.map(activity => {
                  const placed = isPlaced(items, activity.id);
                  const blocked = sheetPlaceAction(items, activity.id) === 'blocked';
                  return (
                    <Pressable
                      key={activity.id}
                      testID={`tomorrow-activity-${activity.id}`}
                      onPress={() => place(activity)}
                      disabled={blocked}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: blocked, selected: placed }}
                      accessibilityLabel={placed ? `${activity.name}, 넣음` : activity.name}
                      style={({ pressed }) => [
                        styles.listCard,
                        placed
                          ? { borderWidth: 2, borderColor: tokens.text.primary }
                          : { borderWidth: 1, borderColor: tokens.border.subtle },
                        pressed && !blocked && !reduceMotion && styles.cardPressed,
                      ]}
                    >
                      <View style={[styles.categoryBar, { backgroundColor: categoryBarColor(activity.category) }]} />
                      <ActivityIcon activity={activity} size={32}
                      flat={!tokens.tintCards}
                      color={tokens.id === 'kids' ? undefined : '#0F1419'}
                    />
                      <Text style={[styles.listName, blocked && styles.cardNameOff]} numberOfLines={1}>{activity.name}</Text>
                      <View
                        style={[
                          styles.checkCircle,
                          placed
                            ? { backgroundColor: tokens.text.primary, borderColor: tokens.text.primary }
                            : { borderColor: tokens.border.subtle },
                        ]}
                      >
                        {placed ? <UiIcon name="check" size={14} color={tokens.bg.surface} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
                <Pressable
                  testID="tomorrow-create-activity"
                  onPress={onCreateActivity}
                  style={styles.link}
                  accessibilityRole="button"
                  accessibilityLabel={REWARD_COPY.createActivity}
                >
                  <Text style={styles.linkText}>{REWARD_COPY.createActivity}</Text>
                </Pressable>
              </ScrollView>
            </>
          ) : (
            <>
              <View style={styles.cards}>
                {activities.slice(0, 3).map((activity, index) => {
                  const placed = isPlaced(items, activity.id);
                  const blocked = sheetPlaceAction(items, activity.id) === 'blocked';
                  return (
                    <Pressable
                      key={activity.id}
                      testID={`tomorrow-card-${index}`}
                      onPress={() => place(activity)}
                      onLongPress={placed ? () => onEditTime(activity.id) : undefined}
                      disabled={blocked}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: blocked, selected: placed }}
                      accessibilityLabel={placed
                        ? `${activity.name}, 넣음, ${formatRateBadge(rate)}`
                        : `${activity.name}, ${formatRateBadge(rate)}`}
                      style={({ pressed }) => [
                        styles.card,
                        { minHeight: compact ? 72 : 96 },
                        placed
                          ? { borderWidth: 2, borderColor: tokens.text.primary }
                          : { borderWidth: 1, borderColor: tokens.border.subtle },
                        pressed && !blocked && !reduceMotion && styles.cardPressed,
                      ]}
                    >
                      <View style={[styles.categoryBar, { backgroundColor: categoryBarColor(activity.category) }]} />
                      <ActivityIcon activity={activity} size={compact ? 40 : 48}
                      flat={!tokens.tintCards}
                      color={tokens.id === 'kids' ? undefined : '#0F1419'}
                    />
                      <View style={styles.cardText}>
                        <Text
                          style={[styles.cardName, blocked && styles.cardNameOff]}
                          numberOfLines={1}
                        >{activity.name}</Text>
                      </View>
                      <Text style={styles.rate}>{formatRateBadge(rate)}</Text>
                      <View
                        style={[
                          styles.checkCircle,
                          placed
                            ? { backgroundColor: tokens.text.primary, borderColor: tokens.text.primary }
                            : { borderColor: tokens.border.subtle },
                        ]}
                      >
                        {placed ? <UiIcon name="check" size={14} color={tokens.bg.surface} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                testID="tomorrow-other-activity"
                onPress={() => { setNote(''); setListMode(true); }}
                disabled={!otherEnabled}
                accessibilityRole="button"
                accessibilityLabel={SHEET_OTHER_ACTIVITY}
                accessibilityState={{ disabled: !otherEnabled }}
                style={({ pressed }) => [
                  styles.other,
                  !otherEnabled && styles.otherOff,
                  pressed && otherEnabled && !reduceMotion && styles.cardPressed,
                ]}
              >
                <Text style={[styles.otherText, !otherEnabled && styles.otherTextOff]}>{SHEET_OTHER_ACTIVITY}</Text>
              </Pressable>

              <Text testID="tomorrow-progress" style={styles.hint} numberOfLines={1}>
                {sealHoldHint && holdToSeal ? SEAL_HOLD_HINT : placedProgressCopy(distinctIds.length)}
              </Text>
              {capLine}
              {note ? <Text style={styles.note}>{note}</Text> : null}
              {capHelper}

              {allowSeal ? (
              <Pressable
                testID="tomorrow-seal"
                onPress={pressSeal}
                onPressIn={holdToSeal ? startSealHold : undefined}
                onPressOut={holdToSeal ? endSealHold : undefined}
                disabled={!canSeal}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.seal}
                accessibilityHint={holdToSeal ? '꾹 누르면 내일 준비가 끝나요' : undefined}
                accessibilityState={{ disabled: !canSeal }}
                style={({ pressed }) => [
                  styles.seal,
                  canSeal
                    ? { backgroundColor: tokens.text.primary }
                    : { borderWidth: 1, borderColor: tokens.border.subtle },
                  !canSeal && styles.sealDisabled,
                  pressed && canSeal && !reduceMotion && styles.cardPressed,
                ]}
              >
                {holdToSeal && canSeal ? (
                  <Animated.View
                    pointerEvents="none"
                    testID="tomorrow-seal-gauge"
                    style={[
                      styles.sealGauge,
                      {
                        backgroundColor: SEAL_GAUGE_FILL,
                        width: sealGauge.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                      },
                    ]}
                  />
                ) : null}
                <Text style={[styles.sealText, canSeal && { color: '#FFFFFF' }, !canSeal && styles.sealTextDisabled]}>
                  {holdToSeal && canSeal ? SEAL_HOLD_LABEL : REWARD_COPY.seal}
                </Text>
              </Pressable>
              ) : (
              <Pressable
                testID="tomorrow-close"
                onPress={requestClose}
                accessibilityRole="button"
                accessibilityLabel={REWARD_COPY.close}
                style={({ pressed }) => [
                  styles.seal,
                  styles.closeButton,
                  pressed && !reduceMotion && styles.cardPressed,
                ]}
              >
                <Text style={styles.sealText}>{REWARD_COPY.close}</Text>
              </Pressable>
              )}
            </>
          )}
        </View>
      </View>
  );

  if (embedded) return frame;
  return (
    <Modal
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onModalClose}
    >
      {frame}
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
    gap: 8,
  },
  title: {
    flex: 1,
  },
  back: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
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
    overflow: 'hidden',
    paddingLeft: 16,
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
    fontWeight: '700',
  },
  cardNameOff: {
    color: SoftPopColors.textSecondary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: BrandAccent.strong,
  },
  chipName: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Fonts.jua,
    fontSize: 15,
    lineHeight: 20,
    color: SoftPopColors.text,
    fontWeight: '700',
  },
  chipRemove: {
    flexShrink: 0,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 20,
    color: SoftPopColors.text,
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
    fontWeight: '600',
  },
  other: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SoftPopColors.background,
    paddingHorizontal: 16,
  },
  /** At the 3-pick cap: no link blue, no press. The hint above says where to add more. */
  otherOff: {
    backgroundColor: SoftPopColors.background,
  },
  otherTextOff: {
    color: SoftPopColors.textSecondary,
  },
  otherText: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SHEET_LINK,
    fontWeight: '700',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 6,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: SoftPopColors.background,
    overflow: 'hidden',
    paddingLeft: 16,
  },
  listName: {
    flex: 1,
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.text,
    fontWeight: '700',
  },
  categoryBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 4,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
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
  closeButton: {
    minHeight: MIN_TOUCH_TARGET,
  },
  chipLit: {
    backgroundColor: BrandAccent.soft,
    borderColor: BrandAccent.text,
  },
  capHelper: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
    backgroundColor: SoftPopColors.background,
    textAlign: 'center',
    paddingVertical: 4,
    borderRadius: 8,
  },
  emptyMessage: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  seal: {
    minHeight: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SealButtonColors.fill,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  sealGauge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  sealDisabled: {
    backgroundColor: SealButtonColors.disabledFill,
  },
  sealText: {
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SealButtonColors.label,
    fontWeight: '700',
  },
  sealTextDisabled: {
    color: SealButtonColors.disabledLabel,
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
