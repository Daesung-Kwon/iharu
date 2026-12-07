import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  consumeTomorrowSheet,
  isTomorrowSheetLaunchValue,
  isTomorrowSheetUrl,
  peekTomorrowSheet,
  queueTomorrowSheet,
  resetTomorrowSheetForTests,
  tomorrowDeepLinkDeadEnd,
  tomorrowDeepLinkLanding,
  tomorrowDeepLinkPath,
} from './tomorrowLink';

describe('tomorrow sheet url', () => {
  it('recognizes the widget link on the app schemes', () => {
    assert.equal(isTomorrowSheetUrl('iharu://tomorrow'), true);
    assert.equal(isTomorrowSheetUrl('iharu://tomorrow/'), true);
    assert.equal(isTomorrowSheetUrl('iharu://today/tomorrow'), true);
    assert.equal(isTomorrowSheetUrl('iharu://tomorrow-prep'), true);
    assert.equal(isTomorrowSheetUrl('com.dailyschedule.app://tomorrow'), true);
    assert.equal(isTomorrowSheetUrl('iharu://tomorrow?preview=sealed'), true);
  });

  it('ignores other links', () => {
    assert.equal(isTomorrowSheetUrl(null), false);
    assert.equal(isTomorrowSheetUrl(''), false);
    assert.equal(isTomorrowSheetUrl('iharu://plan'), false);
    assert.equal(isTomorrowSheetUrl('iharu://settings'), false);
    assert.equal(isTomorrowSheetUrl('https://example.com/tomorrow'), false);
    assert.equal(isTomorrowSheetUrl('not a url'), false);
  });

  it('maps the simctl sheet arg without sending it to Settings', () => {
    assert.equal(isTomorrowSheetLaunchValue('tomorrow'), true);
    assert.equal(isTomorrowSheetLaunchValue(' tomorrow-prep '), true);
    assert.equal(isTomorrowSheetLaunchValue('weeklyPromise'), false);
    assert.equal(isTomorrowSheetLaunchValue(''), false);
    assert.equal(isTomorrowSheetLaunchValue(1), false);
  });
});

describe('tomorrow link and the settings PIN', () => {
  it('opens the sheet immediately when the lock is off', () => {
    assert.deepEqual(tomorrowDeepLinkPath(false), ['sheet']);
    assert.equal(tomorrowDeepLinkLanding({ hasPin: false, result: 'pending' }), 'sheet');
    assert.equal(tomorrowDeepLinkDeadEnd({ hasPin: false, result: 'pending' }), false);
  });

  it('goes through the lock and then the sheet', () => {
    assert.deepEqual(tomorrowDeepLinkPath(true), ['lock', 'sheet']);
    assert.equal(tomorrowDeepLinkPath(true).at(-1), 'sheet');
    assert.equal(tomorrowDeepLinkLanding({ hasPin: true, result: 'pending' }), 'lock');
    assert.equal(tomorrowDeepLinkLanding({ hasPin: true, result: 'unlocked' }), 'sheet');
    assert.equal(tomorrowDeepLinkDeadEnd({ hasPin: true, result: 'pending' }), false);
    assert.equal(tomorrowDeepLinkDeadEnd({ hasPin: true, result: 'unlocked' }), false);
  });

  it('lands on Today if the lock is cancelled', () => {
    assert.equal(tomorrowDeepLinkLanding({ hasPin: true, result: 'cancelled' }), 'today');
    assert.equal(tomorrowDeepLinkDeadEnd({ hasPin: true, result: 'cancelled' }), false);
  });
});

describe('tomorrow sheet queue', () => {
  it('holds the request until Today consumes it', () => {
    resetTomorrowSheetForTests();
    let hits = 0;
    const { subscribeTomorrowSheet } = require('./tomorrowLink') as typeof import('./tomorrowLink');
    const stop = subscribeTomorrowSheet(() => { hits += 1; });
    assert.equal(peekTomorrowSheet(), false);
    queueTomorrowSheet();
    assert.equal(peekTomorrowSheet(), true);
    assert.equal(hits, 1);
    assert.equal(consumeTomorrowSheet(), true);
    assert.equal(consumeTomorrowSheet(), false);
    stop();
    resetTomorrowSheetForTests();
  });
});

describe('tomorrow link wiring', () => {
  it('selects Today and does not leave the request on the settings gate', () => {
    const deepLink = readFileSync('src/navigation/tabDeepLink.ts', 'utf8');
    const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
    assert.ok(deepLink.includes('isTomorrowSheetUrl'));
    assert.ok(deepLink.includes('isTomorrowSheetLaunchValue'));
    assert.ok(deepLink.includes("queueTabFromLaunchValue('today')"));
    assert.ok(today.includes('tomorrowDeepLinkLanding'));
    assert.ok(today.includes('consumeTomorrowSheet'));
    assert.ok(today.includes('loadSettingsPin'));
  });
});
