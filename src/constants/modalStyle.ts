/**
 * One look for every modal, sheet and dialog.
 * Reference: ActivityFormModal (활동 추가/수정). 20pt corners, white face,
 * 1px border, system title, round close button. No card shadow.
 *
 * - Sheets (bottom, slide):  ModalBackdrop + modalStyles.sheetOverlay + modalStyles.sheet
 * - Dialogs (centred, fade): ModalBackdrop + modalStyles.dialogOverlay + modalStyles.dialog
 * No drag handle: none of the sheets can be dragged, so a handle would promise a
 * gesture that does nothing.
 */
import { Platform, StyleSheet, type ModalProps } from 'react-native';
import { Fonts } from './fonts';
import { SheetChrome, SoftPopColors } from './theme';
import { SHEET_MAX_WIDTH } from '../utils/safeArea';

/**
 * iPad modals otherwise default to portrait and rotate the window.
 * Phones are already portrait-only; these match the iPad orientations.
 */
export const MODAL_SUPPORTED_ORIENTATIONS: NonNullable<ModalProps['supportedOrientations']> = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
];

export const MODAL_BACKDROP_COLOR = SheetChrome.backdrop;
export const MODAL_RADIUS = SheetChrome.radius;
export const DIALOG_MAX_WIDTH = 420;
export const MODAL_ANIMATION = { sheet: 'slide', dialog: 'fade' } as const;

const shadow = (_dy: number) => ({
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
});

export const modalStyles = StyleSheet.create({
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dialogOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: SHEET_MAX_WIDTH,
    alignSelf: 'center',
    backgroundColor: SoftPopColors.white,
    borderTopLeftRadius: MODAL_RADIUS,
    borderTopRightRadius: MODAL_RADIUS,
    borderWidth: 1,
    borderColor: '#EBEBEB',
    ...shadow(0),
  },
  /** Horizontal and top inset shared by the three bottom sheets. */
  sheetInset: {
    paddingHorizontal: SheetChrome.paddingHorizontal,
    paddingTop: SheetChrome.paddingTop,
  },
  dialog: {
    width: '100%',
    maxWidth: DIALOG_MAX_WIDTH,
    backgroundColor: SoftPopColors.white,
    borderRadius: MODAL_RADIUS,
    borderWidth: 1,
    borderColor: '#EBEBEB',
    padding: 24,
    ...shadow(8),
  },
  title: {
    fontSize: 24,
    lineHeight: 32,
    fontFamily: Fonts.system,
    fontWeight: '700',
    color: SoftPopColors.text,
  },
  closeButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.background,
    shadowOpacity: 0,
    elevation: 0,
  },
  closeButtonPressed: {
    opacity: 0.72,
    shadowOpacity: 0,
    elevation: 0,
  },
});
