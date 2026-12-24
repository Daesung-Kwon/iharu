/** Google Play readiness: package, SDK pins, ads, alarms, storage, EAS, IAP. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const app = () => JSON.parse(read('app.json')).expo;
const eas = () => JSON.parse(read('eas.json'));
const buildProperties = () => {
  const plugin = app().plugins.find(
    (p: unknown) => Array.isArray(p) && p[0] === 'expo-build-properties',
  );
  assert.ok(plugin, 'expo-build-properties plugin missing from app.json');
  return plugin[1];
};

test('B1: Android package and applicationId stay com.iharu.app', () => {
  assert.equal(app().android.package, 'com.iharu.app');
  assert.ok(read('android/app/build.gradle').includes("applicationId 'com.iharu.app'"));
});

test('B2: expo-build-properties pins Android target 36, compile 36, min 24', () => {
  const props = buildProperties();
  assert.equal(props.android.targetSdkVersion, 36);
  assert.equal(props.android.compileSdkVersion, 36);
  assert.equal(props.android.minSdkVersion, 24);
});

test('B3: advertising ID is removed and google-mobile-ads is not a dependency', () => {
  const blocked: string[] = app().android.blockedPermissions;
  assert.ok(blocked.includes('com.google.android.gms.permission.AD_ID'));
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.ok(manifest.includes('com.google.android.gms.permission.AD_ID" tools:node="remove"'));
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.equal(deps['google-mobile-ads'], undefined);
  assert.equal(deps['react-native-google-mobile-ads'], undefined);
  assert.ok(!read('package.json').includes('google-mobile-ads'));
});

test('B4: manifest removes overlay and USE_EXACT_ALARM, declares SCHEDULE_EXACT_ALARM', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.ok(manifest.includes('SYSTEM_ALERT_WINDOW" tools:node="remove"'));
  assert.ok(manifest.includes('USE_EXACT_ALARM" tools:node="remove"'));
  assert.ok(
    manifest.includes('android.permission.SCHEDULE_EXACT_ALARM"/>') ||
      manifest.includes('android.permission.SCHEDULE_EXACT_ALARM"'),
  );
  assert.ok(!/android.permission.SCHEDULE_EXACT_ALARM"[^>]*tools:node="remove"/.test(manifest));
});

test('B5: legacy storage permissions are capped at SDK 32', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /READ_EXTERNAL_STORAGE" android:maxSdkVersion="32"/);
  assert.match(manifest, /WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="32"/);
});

test('B6: production EAS Android builds an app-bundle and submits to internal', () => {
  const cfg = eas();
  assert.equal(cfg.build.production.android.buildType, 'app-bundle');
  assert.equal(cfg.submit.production.android.track, 'internal');
});

test('B7: reward expansion SKU and expo-iap stay in the project', () => {
  const src = read('src/utils/rewardExpansion.ts');
  assert.ok(src.includes('com.dailyschedule.app.reward_expansion'));
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies['expo-iap']);
});
