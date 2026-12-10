/**
 * Shows the date-change toast after the sheet close animation.
 * Feature's guard calls requestPlanDateChangedToast(); this hook only displays it.
 *
 * Modal.onDismiss is iOS-only (RN 0.81). The effect watches the sheet go
 * open → closed and shows after DATE_TOAST_CLOSE_DELAY_MS on both platforms.
 * On iOS, onDismiss and that timer share one delivery, so the toast fires once.
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import {
  beginDateToastDelivery,
  cancelDateToastDelivery,
  claimDateToastShow,
  clearSealFailureSuppression,
  DATE_TOAST_CLOSE_DELAY_MS,
  dateToastEffectShouldArm,
  dateToastShouldDropOnReopen,
  deliverDateToast,
  PLAN_DATE_CHANGED_TOAST,
  subscribePlanDateChangedToast,
  type DateToastDelivery,
  type PlanDateToastPhase,
} from '../utils/planDateToast';

export function usePlanDateToast(
  open: boolean,
  close: () => void,
  show: (message: string) => void,
): () => void {
  const pending = useRef(false);
  const wasOpen = useRef(open);
  const delivery = useRef<DateToastDelivery>({ pending: false, consumed: false });
  const openRef = useRef(open);
  const closeRef = useRef(close);
  const showRef = useRef(show);
  openRef.current = open;
  closeRef.current = close;
  showRef.current = show;

  const showIfDelivered = () => {
    const next = deliverDateToast(delivery.current);
    delivery.current = next.delivery;
    if (!next.show) return;
    pending.current = false;
    clearSealFailureSuppression();
    if (!claimDateToastShow()) return;
    showRef.current(PLAN_DATE_CHANGED_TOAST);
  };

  useEffect(() => subscribePlanDateChangedToast((phase: PlanDateToastPhase) => {
    if (phase === 'close') {
      if (!openRef.current) return false;
      pending.current = true;
      delivery.current = beginDateToastDelivery();
      closeRef.current();
      return true;
    }
    if (pending.current) return false;
    clearSealFailureSuppression();
    if (!claimDateToastShow()) return false;
    showRef.current(PLAN_DATE_CHANGED_TOAST);
    return true;
  }), []);

  useEffect(() => {
    const was = wasOpen.current;
    wasOpen.current = open;
    if (dateToastShouldDropOnReopen({ wasOpen: was, isOpen: open, pending: pending.current })) {
      pending.current = false;
      delivery.current = cancelDateToastDelivery();
      clearSealFailureSuppression();
      return;
    }
    if (!dateToastEffectShouldArm({ wasOpen: was, isOpen: open, pending: pending.current })) return;
    const timer = setTimeout(showIfDelivered, DATE_TOAST_CLOSE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [open]);

  return () => {
    // iOS Modal.onDismiss. Android never calls this.
    if (Platform.OS !== 'ios') return;
    showIfDelivered();
  };
}
