/**
 * Text helpers. UI type is the system font.
 */

import { TextStyle } from 'react-native';
import { Fonts } from '../constants/fonts';

export const withJuaFont = <T extends TextStyle>(style: T): T => {
  return {
    ...style,
    fontFamily: Fonts.system,
  };
};

export const mergeWithJuaFont = (...styles: (TextStyle | undefined | null | false)[]): TextStyle => {
  const merged = Object.assign({}, ...styles.filter(Boolean));
  return {
    ...merged,
    fontFamily: Fonts.system,
  };
};
