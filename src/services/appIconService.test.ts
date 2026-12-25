import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ICON_ERROR_MESSAGE,
  APP_ICON_OPTIONS,
  APP_ICON_STORAGE_KEY,
  APP_ICON_UNSUPPORTED_MESSAGE,
  appIconIdFromNativeName,
  createAppIconService,
  nativeNameForAppIcon,
  type AppIconNative,
  type AppIconStorage,
} from './appIconService';

class MemoryStorage implements AppIconStorage {
  values = new Map<string, string>();
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) { this.values.set(key, value); }
}

function fakeNative(initial: string | null = null, supported = true): AppIconNative & { name: string | null; calls: Array<string | null> } {
  const state = {
    name: initial,
    calls: [] as Array<string | null>,
    supportsAlternateIcons: () => supported,
    getAppIconName: () => state.name,
    setAlternateAppIcon: async (name: string | null) => {
      state.calls.push(name);
      state.name = name;
      return name;
    },
  };
  return state;
}

describe('app icon options', () => {
  it('lists 낮 해님 as default and 밤 해님 as Dark', () => {
    assert.deepEqual(APP_ICON_OPTIONS.map(option => option.id), ['default', 'dark']);
    assert.equal(APP_ICON_OPTIONS[0].label, '낮 해님');
    assert.equal(APP_ICON_OPTIONS[1].label, '밤 해님');
    assert.equal(nativeNameForAppIcon('default'), null);
    assert.equal(nativeNameForAppIcon('dark'), 'Dark');
    assert.equal(appIconIdFromNativeName(null), 'default');
    assert.equal(appIconIdFromNativeName('Dark'), 'dark');
  });
});

describe('appIconService', () => {
  it('reads the native default icon and syncs storage', async () => {
    const storage = new MemoryStorage();
    await storage.setItem(APP_ICON_STORAGE_KEY, 'dark');
    const service = createAppIconService({ native: fakeNative(null), storage });
    assert.equal(service.isAppIconSwitchingSupported(), true);
    assert.equal(await service.getCurrentAppIcon(), 'default');
    assert.equal(await storage.getItem(APP_ICON_STORAGE_KEY), 'default');
  });

  it('switches from default to the dark alternate and persists it', async () => {
    const native = fakeNative(null);
    const storage = new MemoryStorage();
    const service = createAppIconService({ native, storage });
    const result = await service.setAppIcon('dark');
    assert.deepEqual(result, { ok: true, changed: true, id: 'dark' });
    assert.deepEqual(native.calls, ['Dark']);
    assert.equal(await service.getCurrentAppIcon(), 'dark');
    assert.equal(await storage.getItem(APP_ICON_STORAGE_KEY), 'dark');
  });

  it('switches back to the default icon with a null native name', async () => {
    const native = fakeNative('Dark');
    const storage = new MemoryStorage();
    const service = createAppIconService({ native, storage });
    const result = await service.setAppIcon('default');
    assert.deepEqual(result, { ok: true, changed: true, id: 'default' });
    assert.deepEqual(native.calls, [null]);
    assert.equal(await storage.getItem(APP_ICON_STORAGE_KEY), 'default');
  });

  it('treats a tap on the already-active icon as a no-op', async () => {
    const native = fakeNative('Dark');
    const storage = new MemoryStorage();
    const service = createAppIconService({ native, storage });
    const result = await service.setAppIcon('dark');
    assert.deepEqual(result, { ok: true, changed: false, id: 'dark' });
    assert.deepEqual(native.calls, []);
  });

  it('falls back when the native module is missing', async () => {
    const storage = new MemoryStorage();
    await storage.setItem(APP_ICON_STORAGE_KEY, 'dark');
    const service = createAppIconService({ native: null, storage });
    assert.equal(service.isAppIconSwitchingSupported(), false);
    assert.equal(await service.getCurrentAppIcon(), 'dark');
    const result = await service.setAppIcon('default');
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'unsupported');
      assert.equal(result.message, APP_ICON_UNSUPPORTED_MESSAGE);
      assert.equal(result.id, 'dark');
    }
    assert.equal(await storage.getItem(APP_ICON_STORAGE_KEY), 'dark');
  });

  it('falls back when the runtime reports alternate icons unsupported', async () => {
    const service = createAppIconService({
      native: fakeNative(null, false),
      storage: new MemoryStorage(),
    });
    assert.equal(service.isAppIconSwitchingSupported(), false);
    const result = await service.setAppIcon('dark');
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'unsupported');
  });

  it('returns a typed error when the native switch throws', async () => {
    const native = fakeNative(null);
    native.setAlternateAppIcon = async () => {
      throw new Error('native failed');
    };
    const storage = new MemoryStorage();
    const service = createAppIconService({ native, storage });
    const result = await service.setAppIcon('dark');
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'error');
      assert.equal(result.message, APP_ICON_ERROR_MESSAGE);
      assert.equal(result.id, 'default');
    }
    assert.equal(await storage.getItem(APP_ICON_STORAGE_KEY), null);
  });

  it('returns a typed error when Android swallows a failed switch', async () => {
    const native = fakeNative(null);
    native.setAlternateAppIcon = async (name) => {
      native.calls.push(name);
      return name;
    };
    const service = createAppIconService({ native, storage: new MemoryStorage() });
    const result = await service.setAppIcon('dark');
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'error');
  });

  it('rejects an unknown icon id without calling native', async () => {
    const native = fakeNative(null);
    const service = createAppIconService({ native, storage: new MemoryStorage() });
    const result = await service.setAppIcon('tinted');
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'invalid');
    assert.deepEqual(native.calls, []);
  });

  it('keeps the stored icon when native reads throw', async () => {
    const native = fakeNative(null);
    native.getAppIconName = () => {
      throw new Error('unavailable');
    };
    const storage = new MemoryStorage();
    await storage.setItem(APP_ICON_STORAGE_KEY, 'dark');
    const service = createAppIconService({ native, storage });
    assert.equal(await service.getCurrentAppIcon(), 'dark');
  });
});
