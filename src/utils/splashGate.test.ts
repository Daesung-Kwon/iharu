import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSplashGate,
  notifyFirstScreenLayout,
  setFirstScreenLayoutListener,
  SPLASH_FADE_MS,
  SPLASH_SAFETY_TIMEOUT_MS,
} from './splashGate';

describe('splashGate', () => {
  it('hides only after both first layout and theme ready', () => {
    let calls = 0;
    const gate = createSplashGate(() => { calls += 1; });
    gate.onFirstLayout();
    assert.equal(calls, 0);
    gate.onThemeReady();
    assert.equal(calls, 1);
  });

  it('hides when theme is ready before layout', () => {
    let calls = 0;
    const gate = createSplashGate(() => { calls += 1; });
    gate.onThemeReady();
    assert.equal(calls, 0);
    gate.onFirstLayout();
    assert.equal(calls, 1);
  });

  it('hides once even if layout, theme, and timeout repeat', () => {
    let calls = 0;
    let hiddenNotices = 0;
    const gate = createSplashGate(() => { calls += 1; }, () => { hiddenNotices += 1; });
    gate.onFirstLayout();
    gate.onThemeReady();
    gate.onFirstLayout();
    gate.onThemeReady();
    gate.forceHide();
    gate.forceHide();
    assert.equal(calls, 1);
    assert.equal(hiddenNotices, 1);
    assert.equal(gate.isHidden(), true);
  });

  it('safety timeout hides even if readiness never arrives', () => {
    let calls = 0;
    const gate = createSplashGate(() => { calls += 1; });
    gate.forceHide();
    assert.equal(calls, 1);
    gate.onFirstLayout();
    gate.onThemeReady();
    assert.equal(calls, 1);
  });

  it('swallows hide failures', async () => {
    const gate = createSplashGate(() => Promise.reject(new Error('no splash')));
    assert.doesNotThrow(() => gate.forceHide());
    await new Promise(r => setTimeout(r, 0));
  });

  it('routes the first screen layout to the registered listener', () => {
    let hits = 0;
    setFirstScreenLayoutListener(() => { hits += 1; });
    notifyFirstScreenLayout();
    setFirstScreenLayoutListener(null);
    notifyFirstScreenLayout();
    assert.equal(hits, 1);
  });

  it('uses a 200ms fade and a 3s safety timeout by default', () => {
    assert.equal(SPLASH_FADE_MS, 200);
    assert.equal(SPLASH_SAFETY_TIMEOUT_MS, 3000);
  });
});
