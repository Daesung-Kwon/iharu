/**
 * UI type is the system font. BMJUA is not used in styles.
 */

export const Fonts = {
  /** Kept so older call sites compile. The value is the system font. */
  jua: 'System',
  system: 'System',
} as const;

export const GlobalFontStyles = {
  default: {
    fontFamily: Fonts.system,
  },
  heading: {
    fontFamily: Fonts.system,
    fontWeight: '700' as const,
  },
  body: {
    fontFamily: Fonts.system,
  },
  caption: {
    fontFamily: Fonts.system,
    fontSize: 13,
  },
};
