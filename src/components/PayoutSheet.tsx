/**
 * Parent records a cash payout. Amount and memo. No store, no ₩ sign.
 */
import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, Pressable, StyleSheet, TextInput, Platform, KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import ModalBackdrop, { sheetFrameStyle } from './ModalBackdrop';
import { MODAL_SUPPORTED_ORIENTATIONS, modalStyles } from '../constants/modalStyle';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { REWARD_COPY, parsePayoutAmount } from '../utils/tomorrowPlan';
import NumericKeypad from './NumericKeypad';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave: (amount: number, memo: string) => Promise<boolean>;
};

export default function PayoutSheet({ visible, onClose, onSave }: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setAmount('');
    setMemo('');
    setNote('');
    setSaving(false);
  }, [visible]);

  const save = () => {
    const memoText = memo.trim();
    if (!memoText) {
      setNote(REWARD_COPY.payoutMemoHint);
      return;
    }
    const parsed = parsePayoutAmount(amount);
    if (parsed == null) {
      setNote(REWARD_COPY.payoutAmountHint);
      return;
    }
    setSaving(true);
    onSave(parsed, memoText)
      .then(ok => {
        if (ok) onClose();
        else setNote(REWARD_COPY.payoutFailed);
      })
      .catch(() => { setNote(REWARD_COPY.payoutFailed); })
      .finally(() => { setSaving(false); });
  };

  return (
    <Modal
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={modalStyles.sheetOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ModalBackdrop onPress={saving ? undefined : onClose} />
        <View style={[sheetFrameStyle(insets.bottom), styles.sheet]}>
          <View style={styles.headerRow}>
            <Text style={modalStyles.title}>{REWARD_COPY.payout}</Text>
            <Pressable
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={REWARD_COPY.close}
              style={modalStyles.closeButton}
            >
              <MaterialIcons name="close" size={24} color={SoftPopColors.text} />
            </Pressable>
          </View>
          <Text style={styles.label}>{REWARD_COPY.payoutAmount}</Text>
          <Text
            testID="payout-amount"
            accessibilityLabel={REWARD_COPY.payoutAmount}
            style={[styles.input, !amount && styles.placeholder]}
          >
            {amount || '1000'}
          </Text>
          <NumericKeypad
            testID="payout-keypad"
            onDigit={(digit) => setAmount(prev => (prev + digit).replace(/\D/g, '').slice(0, 8))}
            onDelete={() => setAmount(prev => prev.slice(0, -1))}
          />
          <Text style={styles.label}>{REWARD_COPY.payoutMemo}</Text>
          <TextInput
            value={memo}
            onChangeText={setMemo}
            placeholder="메모"
            placeholderTextColor={SoftPopColors.textSecondary}
            accessibilityLabel={REWARD_COPY.payoutMemo}
            style={styles.input}
            maxLength={40}
          />
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <Pressable
            onPress={save}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={REWARD_COPY.payoutSave}
            style={({ pressed }) => [styles.save, pressed && !reduceMotion && styles.pressed]}
          >
            <Text style={styles.saveText}>{REWARD_COPY.payoutSave}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
  label: {
    fontFamily: Fonts.jua,
    fontSize: 14,
    lineHeight: 20,
    color: SoftPopColors.textSecondary,
  },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 14,
    backgroundColor: SoftPopColors.background,
    paddingHorizontal: 14,
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.text,
    textAlignVertical: 'center',
  },
  placeholder: {
    color: SoftPopColors.textSecondary,
  },
  note: {
    fontFamily: Fonts.jua,
    fontSize: 13,
    lineHeight: 18,
    color: BrandAccent.text,
  },
  save: {
    minHeight: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandAccent.strong,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.85,
  },
  saveText: {
    fontFamily: Fonts.jua,
    fontSize: 18,
    lineHeight: 24,
    color: SoftPopColors.white,
    fontWeight: Platform.OS === 'android' ? 'normal' : '700',
  },
});
