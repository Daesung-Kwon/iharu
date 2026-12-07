/**
 * Shows the date-change toast after the sheet close animation.
 * Feature's guard calls requestPlanDateChangedToast(); this hook only displays it.
 */
import { useEffect, useRef } from 'react';
import {
  claimDateToastShow,
  clearSealFailureSuppression,
  PLAN_DATE_CHANGED_TOAST,
  subscribePlanDateChangedToast,
  type PlanDateToastPhase,
} from '../utils/planDateToast';

export function usePlanDateToast(
  open: boolean,
  close: () => void,
  show: (message: string) => void,
): () => void {
  const pending = useRef(false);
  const openRef = useRef(open);
  const closeRef = useRef(close);
  const showRef = useRef(show);
  openRef.current = open;
  closeRef.current = close;
  showRef.current = show;

  useEffect(() => subscribePlanDateChangedToast((phase: PlanDateToastPhase) => {
    if (phase === 'close') {
      if (!openRef.current) return false;
      pending.current = true;
      closeRef.current();
      return true;
    }
    if (pending.current) return false;
    clearSealFailureSuppression();
    if (!claimDateToastShow()) return false;
    showRef.current(PLAN_DATE_CHANGED_TOAST);
    return true;
  }), []);

  return () => {
    if (!pending.current) return;
    pending.current = false;
    clearSealFailureSuppression();
    if (!claimDateToastShow()) return;
    showRef.current(PLAN_DATE_CHANGED_TOAST);
  };
}
