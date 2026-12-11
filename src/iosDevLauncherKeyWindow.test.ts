/**
 * Repro for the iOS Debug (expo-dev-client) launch crash on iOS 27 simulators
 * after the scene lifecycle landed in #42. Release is unaffected: expo-dev-launcher
 * 6.0.20 is registered only in Debug.
 *
 * Invariant:
 *
 * ExpoDevLauncherAppDelegateSubscriber.application(_:didFinishLaunchingWithOptions:)
 * runs inside AppDelegate's `super.application` call. It resolves
 *
 *   UIApplication.shared.delegate?.window
 *     ?? UIApplication.shared.windows.filter { $0.isKeyWindow }.first
 *
 * and fatalErrors with "Cannot find the keyWindow. Make sure to call
 * `window.makeKeyAndVisible()`." when both are nil. `autoSetupStart` then
 * throws unless `startReactNative` has already run (`autoSetupPrepare`).
 * UIKit connects the scene only after didFinishLaunching returns, so the
 * Debug section of that method — and only that section — must, before
 * `return super.application`:
 *
 *   1. create a UIWindow
 *   2. assign it to self.window (the delegate window the subscriber reads)
 *   3. makeKeyAndVisible() so the isKeyWindow fallback also succeeds
 *   4. startReactNative(in: that same window)
 *
 * SceneDelegate.scene(_:willConnectTo:options:) on the Debug path must hand
 * that same window to the connecting UIWindowScene and return without a
 * second startReactNative. The code after that Debug block is the Release
 * path from #42: UIWindow(windowScene:), cold-start URLs copied into
 * launchOptions, and one startReactNative. Info.plist must still declare
 * the single-window scene manifest that iOS 27 requires.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const methodBody = (source: string, signature: string) => {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `missing ${signature}`);
  const open = source.indexOf('{', start);
  assert.notEqual(open, -1, `missing body for ${signature}`);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  assert.fail(`unbalanced braces for ${signature}`);
};

const debugSection = (body: string, label: string) => {
  const start = body.indexOf('#if DEBUG');
  assert.notEqual(start, -1, `${label}: Debug section is missing`);
  const end = body.indexOf('#endif', start);
  assert.notEqual(end, -1, `${label}: #if DEBUG is not closed`);
  assert.equal(body.indexOf('#if DEBUG', start + 1), -1, `${label}: expected one Debug section`);
  return { before: body.slice(0, start), block: body.slice(start, end), after: body.slice(end + '#endif'.length) };
};

const at = (haystack: string, needle: string, label: string) => {
  const index = haystack.indexOf(needle);
  assert.notEqual(index, -1, `${label}: missing ${JSON.stringify(needle)}`);
  return index;
};

test('Debug dev-launcher path keys the delegate window before super.application, Release scene path stays', () => {
  const appDelegate = stripComments(read('ios/i/AppDelegate.swift'));
  const launching = methodBody(
    appDelegate,
    'didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil',
  );
  const launchingDebug = debugSection(launching, 'didFinishLaunchingWithOptions');

  assert.equal(launchingDebug.before.includes('startReactNative'), false);
  assert.equal(launchingDebug.before.includes('makeKeyAndVisible'), false);
  assert.equal(launchingDebug.before.includes('UIWindow('), false);

  const created = at(launchingDebug.block, 'UIWindow(frame:', 'Debug didFinishLaunching');
  const assigned = at(launchingDebug.block, 'self.window = window', 'Debug didFinishLaunching');
  const keyed = at(launchingDebug.block, 'makeKeyAndVisible()', 'Debug didFinishLaunching');
  const started = at(launchingDebug.block, 'startReactNative(', 'Debug didFinishLaunching');
  const inThatWindow = at(launchingDebug.block, 'in: window', 'Debug didFinishLaunching');
  assert.ok(created < assigned, 'create the window before assigning delegate.window');
  assert.ok(assigned < keyed, 'assign delegate.window before makeKeyAndVisible()');
  assert.ok(keyed < started, 'makeKeyAndVisible() before startReactNative');
  assert.ok(started < inThatWindow, 'startReactNative must receive that same window');
  assert.equal(launchingDebug.block.split('startReactNative(').length - 1, 1);

  assert.equal(launchingDebug.after.includes('startReactNative'), false);
  assert.equal(launchingDebug.after.includes('makeKeyAndVisible'), false);
  assert.equal(launchingDebug.after.includes('UIWindow('), false);
  const superCall = at(
    launchingDebug.after,
    'return super.application(application, didFinishLaunchingWithOptions: launchOptions)',
    'didFinishLaunchingWithOptions',
  );
  assert.ok(superCall >= 0);

  const scene = methodBody(appDelegate, 'willConnectTo session: UISceneSession');
  const sceneDebug = debugSection(scene, 'scene(_:willConnectTo:options:)');
  assert.equal(sceneDebug.block.includes('startReactNative'), false, 'Debug scene path must not start React Native again');
  const attach = at(sceneDebug.block, 'window.windowScene = windowScene', 'Debug scene');
  const adopt = at(sceneDebug.block, 'self.window = window', 'Debug scene');
  const rekey = at(sceneDebug.block, 'makeKeyAndVisible()', 'Debug scene');
  const leave = at(sceneDebug.block, 'return', 'Debug scene');
  assert.ok(attach < adopt && adopt < rekey && rekey < leave, 'attach the existing window to the scene, key it, then return');

  assert.equal(sceneDebug.before.includes('startReactNative'), false);
  assert.equal(sceneDebug.before.includes('UIWindow('), false);
  const sceneWindow = at(sceneDebug.after, 'UIWindow(windowScene: windowScene)', 'Release scene');
  const sceneDelegateWindow = at(sceneDebug.after, 'appDelegate.window = window', 'Release scene');
  const coldStartUrl = at(sceneDebug.after, 'connectionOptions.urlContexts', 'Release scene');
  const sceneStart = at(sceneDebug.after, 'startReactNative(', 'Release scene');
  assert.ok(sceneWindow < sceneDelegateWindow, 'Release still publishes the scene window on the app delegate');
  assert.ok(coldStartUrl < sceneStart, 'Release still copies cold-start URLs before starting React Native');
  assert.equal(sceneDebug.after.split('startReactNative(').length - 1, 1);
  assert.ok(sceneDebug.after.includes('withModuleName: "main"'));

  const plist = read('ios/i/Info.plist');
  assert.match(plist, /<key>UIApplicationSceneManifest<\/key>/);
  assert.match(plist, /<key>UIApplicationSupportsMultipleScenes<\/key>\s*<false\/>/);
  assert.match(plist, /<key>UISceneDelegateClassName<\/key>\s*<string>SceneDelegate<\/string>/);
});
