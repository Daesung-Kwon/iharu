/**
 * Home-screen app icon: 낮 해님 (default / light) and 밤 해님 (Dark).
 * Native switching uses expo-alternate-app-icons on a rebuilt iOS/Android
 * binary. Jest, web, and Expo Go stay on a typed fallback and never throw.
 */

export type AppIconId = 'default' | 'dark';

export type AppIconOption = {
  id: AppIconId;
  label: string;
  nativeName: string | null;
};

export const APP_ICON_OPTIONS: readonly AppIconOption[] = [
  { id: 'default', label: '낮 해님', nativeName: null },
  { id: 'dark', label: '밤 해님', nativeName: 'Dark' },
];

/** Settings preference. Not backed up and not part of a data reset. */
export const APP_ICON_STORAGE_KEY = '@settings.appIcon';

export const APP_ICON_UNSUPPORTED_MESSAGE =
  '이 환경에서는 앱 아이콘을 바꿀 수 없어요. 설치된 앱에서 다시 시도해 주세요.';
export const APP_ICON_ERROR_MESSAGE = '앱 아이콘을 바꾸지 못했어요. 다시 시도해 주세요.';

export type AppIconNative = {
  supportsAlternateIcons: () => boolean;
  getAppIconName: () => string | null;
  setAlternateAppIcon: (name: string | null) => Promise<string | null>;
};

export type AppIconStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type AppIconChangeResult =
  | { ok: true; changed: boolean; id: AppIconId }
  | { ok: false; reason: 'unsupported' | 'error' | 'invalid'; id: AppIconId; message: string };

export function isAppIconId(value: string | null | undefined): value is AppIconId {
  return value === 'default' || value === 'dark';
}

export function nativeNameForAppIcon(id: AppIconId): string | null {
  return id === 'dark' ? 'Dark' : null;
}

export function appIconIdFromNativeName(name: string | null | undefined): AppIconId {
  if (!name || name === 'Default') return 'default';
  return name === 'Dark' ? 'dark' : 'default';
}

function loadNativeModule(): AppIconNative | null {
  try {
    // Lazy so Node tests and web can import this file without the native binary.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-alternate-app-icons') as {
      supportsAlternateIcons?: boolean;
      getAppIconName?: () => string | null;
      setAlternateAppIcon?: (name: string | null) => Promise<string | null>;
    };
    if (
      typeof mod.supportsAlternateIcons !== 'boolean' ||
      typeof mod.getAppIconName !== 'function' ||
      typeof mod.setAlternateAppIcon !== 'function'
    ) {
      return null;
    }
    return {
      supportsAlternateIcons: () => Boolean(mod.supportsAlternateIcons),
      getAppIconName: () => mod.getAppIconName!(),
      setAlternateAppIcon: (name) => mod.setAlternateAppIcon!(name),
    };
  } catch {
    return null;
  }
}

function loadStorage(): AppIconStorage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AsyncStorage = require('@react-native-async-storage/async-storage').default as AppIconStorage;
    if (typeof AsyncStorage?.getItem !== 'function' || typeof AsyncStorage?.setItem !== 'function') {
      return null;
    }
    return AsyncStorage;
  } catch {
    return null;
  }
}

export function createAppIconService(deps: {
  native?: AppIconNative | null;
  storage?: AppIconStorage | null;
} = {}) {
  const native = deps.native === undefined ? loadNativeModule() : deps.native;
  const storage = deps.storage === undefined ? loadStorage() : deps.storage;

  function isAppIconSwitchingSupported(): boolean {
    if (!native) return false;
    try {
      return native.supportsAlternateIcons() === true;
    } catch {
      return false;
    }
  }

  async function readStoredIcon(): Promise<AppIconId> {
    if (!storage) return 'default';
    try {
      const raw = await storage.getItem(APP_ICON_STORAGE_KEY);
      return isAppIconId(raw) ? raw : 'default';
    } catch {
      return 'default';
    }
  }

  async function writeStoredIcon(id: AppIconId): Promise<void> {
    if (!storage) return;
    try {
      await storage.setItem(APP_ICON_STORAGE_KEY, id);
    } catch {
      // Preference write failure should not crash Settings.
    }
  }

  async function getCurrentAppIcon(): Promise<AppIconId> {
    if (isAppIconSwitchingSupported() && native) {
      try {
        const id = appIconIdFromNativeName(native.getAppIconName());
        const stored = await readStoredIcon();
        if (stored !== id) await writeStoredIcon(id);
        return id;
      } catch {
        return readStoredIcon();
      }
    }
    return readStoredIcon();
  }

  async function setAppIcon(id: string): Promise<AppIconChangeResult> {
    const current = await getCurrentAppIcon();
    if (!isAppIconId(id)) {
      return { ok: false, reason: 'invalid', id: current, message: APP_ICON_ERROR_MESSAGE };
    }
    if (id === current) {
      return { ok: true, changed: false, id };
    }
    if (!isAppIconSwitchingSupported() || !native) {
      return { ok: false, reason: 'unsupported', id: current, message: APP_ICON_UNSUPPORTED_MESSAGE };
    }
    try {
      await native.setAlternateAppIcon(nativeNameForAppIcon(id));
      const verified = appIconIdFromNativeName(native.getAppIconName());
      if (verified !== id) {
        return { ok: false, reason: 'error', id: current, message: APP_ICON_ERROR_MESSAGE };
      }
      await writeStoredIcon(id);
      return { ok: true, changed: true, id };
    } catch {
      return { ok: false, reason: 'error', id: current, message: APP_ICON_ERROR_MESSAGE };
    }
  }

  return {
    isAppIconSwitchingSupported,
    getCurrentAppIcon,
    setAppIcon,
  };
}

const defaultService = createAppIconService();

export function isAppIconSwitchingSupported(): boolean {
  return defaultService.isAppIconSwitchingSupported();
}

export function getCurrentAppIcon(): Promise<AppIconId> {
  return defaultService.getCurrentAppIcon();
}

export function setAppIcon(id: string): Promise<AppIconChangeResult> {
  return defaultService.setAppIcon(id);
}
