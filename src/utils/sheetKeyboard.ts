/**
 * Bottom margin that keeps a Modal sheet's last control above the Android IME.
 *
 * WeeklyPromiseSheet is a React Native Modal, so on Android it is a Dialog.
 * From API 30 the activity reports keyboard height as
 * `imeInsets.bottom - systemBars.bottom` (ReactRootView.checkForKeyboardEvents).
 * The activity soft input mode is adjustResize, not adjustNothing, so the same
 * event puts screenY at the bottom of the visible frame. Edge-to-edge does not
 * resize that frame, and the Dialog's own adjustResize is ignored for the same
 * reason. KeyboardAvoidingView then measures no overlap (`frame.bottom - screenY`
 * is 0) while the IME covers 「저장」.
 *
 * Lift by the reported height plus the bottom system-bar inset that height left
 * out, which puts the sheet's bottom edge on the top of the IME.
 * iOS already uses KeyboardAvoidingView behavior="padding" and must get 0 here
 * so the sheet is not lifted twice (iPhone SE, iPad).
 */
export function modalSheetKeyboardInset(
  platform: string,
  keyboardHeight: number,
  safeBottom = 0,
): number {
  if (platform !== 'android') return 0;
  if (!Number.isFinite(keyboardHeight) || keyboardHeight <= 0) return 0;
  const bar = Number.isFinite(safeBottom) ? Math.max(0, safeBottom) : 0;
  return keyboardHeight + bar;
}
