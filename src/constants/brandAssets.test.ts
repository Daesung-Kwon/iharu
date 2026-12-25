import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..');

function pngInfo(path: string) {
  const buf = readFileSync(path);
  assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', path);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf[25],
  };
}

const ICON_MASTERS = [
  ['assets/icon.png', 1024, 1024, 2],
  ['assets/icon-dark.png', 1024, 1024, 2],
  ['assets/icon-tinted.png', 1024, 1024, 6],
  ['assets/adaptive-icon.png', 1024, 1024, 6],
  ['assets/adaptive-icon-dark.png', 1024, 1024, 6],
  ['assets/adaptive-icon-monochrome.png', 1024, 1024, 6],
  ['assets/splash-icon.png', 1024, 1024, 6],
  ['assets/favicon.png', 48, 48, 2],
  ['ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png', 1024, 1024, 2],
  ['ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-dark-1024x1024@1x.png', 1024, 1024, 2],
  ['ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-tinted-1024x1024@1x.png', 1024, 1024, 6],
] as const;

test('launcher masters and platform marks match the cream sun spec', () => {
  const icon = pngInfo(join(root, 'assets/icon.png'));
  assert.equal(icon.width, 1024);
  assert.equal(icon.height, 1024);
  assert.equal(icon.colorType, 2);

  const dark = pngInfo(join(root, 'assets/icon-dark.png'));
  assert.equal(dark.width, 1024);
  assert.equal(dark.colorType, 2);

  for (const name of ['icon-tinted.png', 'adaptive-icon.png', 'adaptive-icon-dark.png', 'adaptive-icon-monochrome.png', 'splash-icon.png']) {
    const info = pngInfo(join(root, 'assets', name));
    assert.equal(info.width, 1024, name);
    assert.equal(info.height, 1024, name);
    assert.equal(info.colorType, 6, name);
  }

  const notification = pngInfo(join(root, 'assets/notification-icon.png'));
  assert.deepEqual([notification.width, notification.height, notification.colorType], [96, 96, 6]);

  const favicon = pngInfo(join(root, 'assets/favicon.png'));
  assert.equal(favicon.width, 48);
  assert.equal(favicon.colorType, 2);
});

test('B-plan icon masters exist at the required size and App Store color type', () => {
  for (const [rel, width, height, colorType] of ICON_MASTERS) {
    const path = join(root, rel);
    assert.equal(existsSync(path), true, rel);
    const info = pngInfo(path);
    assert.equal(info.width, width, rel);
    assert.equal(info.height, height, rel);
    assert.equal(info.colorType, colorType, rel);
  }
});

test('iOS AppIcon 1024 copies match the assets masters', () => {
  const pairs = [
    ['assets/icon.png', 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png'],
    ['assets/icon-dark.png', 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-dark-1024x1024@1x.png'],
    ['assets/icon-tinted.png', 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-tinted-1024x1024@1x.png'],
  ] as const;
  for (const [master, copy] of pairs) {
    assert.equal(
      readFileSync(join(root, master)).equals(readFileSync(join(root, copy))),
      true,
      `${copy} must match ${master}`,
    );
  }
});

test('app config points splash, icons, and notifications at the new marks', () => {
  const config = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
  assert.equal(config.backgroundColor, '#FFFBF2');
  assert.equal(config.userInterfaceStyle, 'light');
  assert.equal(config.splash.backgroundColor, '#FFFBF2');
  assert.equal(config.splash.image, './assets/splash-icon.png');
  assert.equal(config.ios.backgroundColor, '#FFFBF2');
  assert.deepEqual(config.ios.icon, {
    light: './assets/icon.png',
    dark: './assets/icon-dark.png',
    tinted: './assets/icon-tinted.png',
  });
  assert.equal(config.android.backgroundColor, '#FFFBF2');
  assert.equal(config.android.adaptiveIcon.foregroundImage, './assets/adaptive-icon.png');
  assert.equal(config.android.adaptiveIcon.monochromeImage, './assets/adaptive-icon-monochrome.png');
  assert.equal(config.android.adaptiveIcon.backgroundColor, '#FFFBF2');
  assert.equal(config.web.favicon, './assets/favicon.png');

  const plugins = config.plugins as Array<string | [string, Record<string, unknown>]>;
  const splash = plugins.find(entry => Array.isArray(entry) && entry[0] === 'expo-splash-screen');
  assert.ok(Array.isArray(splash));
  assert.equal('dark' in splash[1], false);
  assert.deepEqual(splash[1], {
    backgroundColor: '#FFFBF2',
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    imageWidth: 200,
  });

  const notifications = plugins.find(entry => Array.isArray(entry) && entry[0] === 'expo-notifications');
  assert.ok(Array.isArray(notifications));
  assert.equal(notifications[1].icon, './assets/notification-icon.png');
  assert.equal(notifications[1].color, '#0F1419');

  const screen = readFileSync(join(root, 'src/screens/SplashScreen.tsx'), 'utf8');
  assert.ok(screen.includes('splash-icon.png'));
  assert.equal(screen.includes('i하루'), false);
  const app = readFileSync(join(root, 'App.tsx'), 'utf8');
  assert.ok(app.includes("backgroundColor: '#FFFBF2'"));
});
