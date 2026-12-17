/**
 * Screen theme. Default is the calm monochrome palette.
 * Kids Color is opt-in and stored so the next launch keeps it.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_THEME,
  DesignTokens,
  KIDS_THEME,
  ScreenThemeId,
  readScreenTheme,
  writeScreenTheme,
} from '../constants/designTokens';

type ThemeContextValue = {
  id: ScreenThemeId;
  tokens: DesignTokens;
  ready: boolean;
  setTheme: (id: ScreenThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  id: 'default',
  tokens: DEFAULT_THEME,
  ready: false,
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<ScreenThemeId>('default');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    // Persisted with SCREEN_THEME_KEY via readScreenTheme / writeScreenTheme.
    readScreenTheme(AsyncStorage).then(stored => {
      if (!alive) return;
      setId(stored);
      setReady(true);
    }).catch(() => {
      if (alive) setReady(true);
    });
    return () => { alive = false; };
  }, []);

  const setTheme = useCallback((next: ScreenThemeId) => {
    setId(next);
    writeScreenTheme(AsyncStorage, next).catch(() => {});
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({
    id,
    tokens: id === 'kids' ? KIDS_THEME : DEFAULT_THEME,
    ready,
    setTheme,
  }), [id, ready, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useDesignTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/** Reports when the saved theme has been read, so the splash can hand off. */
export function ThemeReadySignal({ onReady }: { onReady: () => void }) {
  const { ready } = useDesignTheme();
  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);
  return null;
}
