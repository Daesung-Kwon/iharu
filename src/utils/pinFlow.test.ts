import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decidePinStep, decideRestoreGate, normalizePin } from './pinFlow';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('decidePinStep', () => {
  it('on, then off, then on again', () => {
    let stored: string | null = null;
    const a = decidePinStep({ mode: 'set', pin: '1234', storedPin: stored, pendingPin: '' });
    assert.deepEqual(a, { kind: 'toConfirm', pendingPin: '1234' });
    const b = decidePinStep({ mode: 'confirm', pin: '1234', storedPin: stored, pendingPin: '1234' });
    assert.deepEqual(b, { kind: 'save', pin: '1234' });
    stored = '1234';
    assert.deepEqual(decidePinStep({ mode: 'unlock', pin: '1234', storedPin: stored, pendingPin: '' }), { kind: 'unlocked' });
    assert.equal(decidePinStep({ mode: 'remove', pin: '9999', storedPin: stored, pendingPin: '' }).kind, 'error');
    assert.deepEqual(decidePinStep({ mode: 'remove', pin: '1234', storedPin: stored, pendingPin: '' }), { kind: 'clear' });
    stored = null;
    assert.deepEqual(decidePinStep({ mode: 'set', pin: '5678', storedPin: stored, pendingPin: '1234' }), { kind: 'toConfirm', pendingPin: '5678' });
    assert.deepEqual(decidePinStep({ mode: 'confirm', pin: '5678', storedPin: stored, pendingPin: '5678' }), { kind: 'save', pin: '5678' });
  });
  it('rejects a mismatched confirm and a wrong unlock', () => {
    assert.equal(decidePinStep({ mode: 'confirm', pin: '1235', storedPin: null, pendingPin: '1234' }).kind, 'error');
    assert.equal(decidePinStep({ mode: 'unlock', pin: '0000', storedPin: '1234', pendingPin: '' }).kind, 'error');
  });
  it('ignores incomplete input or no open step', () => {
    assert.equal(decidePinStep({ mode: 'remove', pin: '123', storedPin: '1234', pendingPin: '' }).kind, 'ignore');
    assert.equal(decidePinStep({ mode: null, pin: '1234', storedPin: '1234', pendingPin: '' }).kind, 'ignore');
  });
});

describe('decideRestoreGate', () => {
  it('asks for the PIN only when a settings lock is on', () => {
    assert.equal(decideRestoreGate(false), 'proceed');
    assert.equal(decideRestoreGate(true), 'needPin');
    const screen = readFileSync(join(process.cwd(), 'src/screens/ProfileScreen.tsx'), 'utf8');
    assert.match(screen, /decideRestoreGate\(storedPin != null\) === 'needPin'[\s\S]*?beginRestore\(\)/);
    assert.match(screen, /allowanceParentGateOpen\(\)/);
    assert.match(screen, /restoreAfterPin/);
    assert.match(screen, /resumeRestore && allowanceParentGateOpen\(\)/);
    assert.match(screen, /beginRestoreRef\.current\(\)/);
    const begin = screen.indexOf('const beginRestore = async');
    const assign = screen.indexOf('beginRestoreRef.current = beginRestore');
    const body = screen.slice(begin, assign);
    assert.equal(body.includes('DATA_REPLACED'), false);
    assert.equal(body.includes('setStoredPin'), false);
    assert.equal(body.includes('loadSettingsPin'), false);
  });
});

describe('normalizePin', () => {
  it('keeps the first 4 digits only', () => {
    assert.equal(normalizePin(' 12a3456'), '1234');
    assert.equal(normalizePin(''), '');
  });
});
