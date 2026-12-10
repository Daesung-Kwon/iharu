import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SealButtonColors, SoftPopColors } from '../constants/theme';

function luminance(hex: string): number {
  const ch = (shift: number) => {
    const unit = (parseInt(hex.slice(1), 16) >> shift & 255) / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(16) + 0.7152 * ch(8) + 0.0722 * ch(0);
}
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('disabled 확인 in the PIN and parent-check dialogs', () => {
  it('keeps the disabled label at least 4.5:1 and drops the 0.4 opacity', () => {
    const ratio = contrastRatio(SealButtonColors.disabledLabel, SealButtonColors.disabledFill);
    assert.ok(ratio >= 4.5, String(ratio));
    // Old look: white on #FF6B6B at 40% over white = white on #FFC4C4.
    assert.ok(contrastRatio(SoftPopColors.white, '#FFC4C4') < 4.5);
    for (const file of ['src/components/PinLockModal.tsx', 'src/components/ParentCheckModal.tsx']) {
      const src = readFileSync(join(process.cwd(), file), 'utf8');
      const at = src.indexOf('primaryDisabled:');
      const style = src.slice(at, at + 200);
      assert.equal(style.includes('opacity'), false, file);
      assert.ok(style.includes('SealButtonColors.disabledFill'), file);
      assert.ok(src.includes('primaryTextDisabled'), file);
      assert.ok(src.includes('color: SealButtonColors.disabledLabel'), file);
    }
  });
});
