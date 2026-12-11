/**
 * Read-only recent ledger lines for the child. No actions besides close.
 */
import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import ModalBackdrop from './ModalBackdrop';
import { MODAL_SUPPORTED_ORIENTATIONS, modalStyles } from '../constants/modalStyle';
import { SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { REWARD_COPY } from '../utils/tomorrowPlan';
import { formatAllowanceWon } from '../utils/allowancePoints';
import type { AllowanceEntry, AllowanceKind } from '../utils/allowanceLedger';

const KIND_LABEL: Record<AllowanceKind, string> = {
  plan_card: '계획',
  achieve_item: '완료',
  day_bonus: '하루',
  payout: '지급했어요',
  adjust: '수정',
};

type Props = {
  visible: boolean;
  entries: AllowanceEntry[];
  onClose: () => void;
};

export default function AllowanceHistorySheet({ visible, entries, onClose }: Props) {
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={modalStyles.dialogOverlay}>
        <ModalBackdrop onPress={onClose} />
        <View style={modalStyles.dialog}>
          <View style={styles.header}>
            <Text style={modalStyles.title}>{REWARD_COPY.historyTitle}</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={REWARD_COPY.close}
              style={modalStyles.closeButton}
            >
              <MaterialIcons name="close" size={24} color={SoftPopColors.text} />
            </Pressable>
          </View>
          {entries.length === 0 ? (
            <Text style={styles.empty}>{REWARD_COPY.historyEmpty}</Text>
          ) : (
            entries.map((entry, index) => {
              const label = KIND_LABEL[entry.kind];
              const line = entry.note ? `${label} ${entry.note}` : label;
              return (
                <Text key={entry.id || `${entry.date}-${index}`} style={styles.row}>
                  {line} {formatAllowanceWon(entry.amount)}
                </Text>
              );
            })
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  empty: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
    minHeight: MIN_TOUCH_TARGET,
    textAlignVertical: 'center',
  },
  row: {
    fontFamily: Fonts.jua,
    fontSize: 16,
    lineHeight: 24,
    color: SoftPopColors.text,
    minHeight: MIN_TOUCH_TARGET,
    fontWeight: Platform.OS === 'android' ? 'normal' : '400',
  },
});
