import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  APP_ICON_ERROR_MESSAGE,
  APP_ICON_UNSUPPORTED_MESSAGE,
} from '../services/appIconService';
import {
  APP_ICON_ACTIVE_BORDER,
  APP_ICON_PREVIEW_SIZE,
  appIconOption,
  appIconPickerMessage,
  nextAppIconAfterTap,
  planAppIconTap,
} from './appIconPicker';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('app icon picker helpers', () => {
  it('ignores a tap on the already-active icon', () => {
    assert.equal(planAppIconTap('default', 'default'), 'noop');
    assert.equal(planAppIconTap('dark', 'dark'), 'noop');
    assert.equal(planAppIconTap('default', 'dark'), 'switch');
  });

  it('keeps the current icon when a switch fails', () => {
    assert.equal(
      nextAppIconAfterTap('default', {
        ok: false,
        reason: 'unsupported',
        id: 'default',
        message: APP_ICON_UNSUPPORTED_MESSAGE,
      }),
      'default',
    );
    assert.equal(nextAppIconAfterTap('default', { ok: true, changed: true, id: 'dark' }), 'dark');
    assert.equal(appIconPickerMessage({ ok: true, changed: true, id: 'dark' }), null);
    assert.equal(
      appIconPickerMessage({
        ok: false,
        reason: 'error',
        id: 'default',
        message: APP_ICON_ERROR_MESSAGE,
      }),
      APP_ICON_ERROR_MESSAGE,
    );
  });

  it('exposes the two B-plan labels and ink active border', () => {
    assert.equal(appIconOption('default').label, '낮 해님');
    assert.equal(appIconOption('dark').label, '밤 해님');
    assert.equal(APP_ICON_ACTIVE_BORDER, '#0F1419');
    assert.equal(APP_ICON_PREVIEW_SIZE, 72);
  });
});

describe('settings app icon wiring', () => {
  it('places the picker in Settings and uses the real masters', () => {
    const screen = read('src/screens/ProfileScreen.tsx');
    const picker = read('src/components/AppIconPicker.tsx');
    assert.ok(screen.includes('앱 아이콘'));
    assert.ok(screen.includes('<AppIconPicker'));
    assert.ok(screen.includes('handleAppIconTap'));
    assert.ok(picker.includes("require('../../assets/icon.png')"));
    assert.ok(picker.includes("require('../../assets/icon-dark.png')"));
    assert.ok(picker.includes('낮 해님') || picker.includes('option.label'));
    assert.ok(picker.includes('APP_ICON_ACTIVE_BORDER'));
    assert.ok(picker.includes('ih-check'));
  });

  it('declares iOS Dark and Android launcher aliases without changing ids or versions', () => {
    const app = JSON.parse(read('app.json')).expo;
    const plugin = app.plugins.find((entry: unknown) => Array.isArray(entry) && entry[0] === 'expo-alternate-app-icons');
    assert.ok(Array.isArray(plugin));
    assert.equal(plugin[1][0].name, 'Dark');
    assert.equal(plugin[1][0].ios, './assets/icon-dark.png');
    assert.equal(plugin[1][0].android.backgroundColor, '#16181C');
    assert.equal(app.version, '1.3.1');
    assert.equal(app.ios.buildNumber, '8');
    assert.equal(app.ios.bundleIdentifier, 'com.dailyschedule.app');
    assert.equal(app.android.package, 'com.iharu.app');

    const plist = read('ios/i/Info.plist');
    assert.ok(plist.includes('<string>Dark</string>'));
    assert.ok(plist.includes('CFBundleAlternateIcons'));
    assert.ok(read('ios/i.xcodeproj/project.pbxproj').includes('ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = Dark'));
    assert.equal(
      readFileSync(join(root, 'assets/icon-dark.png')).equals(
        readFileSync(join(root, 'ios/i/Images.xcassets/Dark.appiconset/icon-dark.png')),
      ),
      true,
    );

    const manifest = read('android/app/src/main/AndroidManifest.xml');
    assert.ok(manifest.includes('android:name=".MainActivityDefault"'));
    assert.ok(manifest.includes('android:name=".MainActivityDark"'));
    assert.ok(manifest.includes('@mipmap/ic_launcher_dark'));
    assert.equal(manifest.includes('android.intent.category.LAUNCHER'), true);
    const activityBlock = manifest.slice(
      manifest.indexOf('android:name=".MainActivity"'),
      manifest.indexOf('android:name=".MainActivityDefault"'),
    );
    assert.equal(activityBlock.includes('android.intent.category.LAUNCHER'), false);
    assert.ok(read('android/app/build.gradle').includes('versionCode 2'));
    assert.ok(read('android/app/src/main/res/values/colors.xml').includes('iconBackgroundDark'));
  });
});
