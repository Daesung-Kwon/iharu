import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Pressable disabled prop on confirmation buttons', () => {
  it('PinLockModal has disabled prop matching accessibilityState', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/PinLockModal.tsx'), 'utf8');
    const idx = src.indexOf("accessibilityState={{ disabled: pin.length !== PIN_LENGTH }}");
    assert.ok(idx >= 0, 'PinLockModal accessibilityState not found');
    const block = src.slice(idx, idx + 350);
    assert.ok(block.includes('disabled={pin.length !== PIN_LENGTH}'), block);
  });

  it('ParentCheckModal has disabled prop matching accessibilityState', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/ParentCheckModal.tsx'), 'utf8');
    const idx = src.indexOf("accessibilityState={{ disabled: coolingDown || !answer }}");
    assert.ok(idx >= 0, 'ParentCheckModal accessibilityState not found');
    const block = src.slice(idx, idx + 350);
    assert.ok(block.includes('disabled={coolingDown || !answer}'), block);
  });
});
