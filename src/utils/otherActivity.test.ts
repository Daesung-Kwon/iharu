import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { otherActivityEnabled, SHEET_ITEM_CAP } from './planAhead';

describe('「다른 활동」 at the 3-pick cap', () => {
  it('is disabled and greyed once 3 distinct activities are picked', () => {
    assert.equal(otherActivityEnabled(0), true);
    assert.equal(otherActivityEnabled(SHEET_ITEM_CAP - 1), true);
    assert.equal(otherActivityEnabled(SHEET_ITEM_CAP), false);
    assert.equal(otherActivityEnabled(SHEET_ITEM_CAP + 2), false);
    const sheet = readFileSync(join(process.cwd(), 'src/components/TomorrowSheet.tsx'), 'utf8');
    const start = sheet.indexOf('testID="tomorrow-other-activity"');
    const block = sheet.slice(start, start + 900);
    assert.ok(block.includes('disabled={!otherEnabled}'), block);
    assert.ok(block.includes('accessibilityState={{ disabled: !otherEnabled }}'), block);
    assert.ok(block.includes('styles.otherTextOff'), block);
    const off = sheet.slice(sheet.indexOf('otherTextOff: {'), sheet.indexOf('otherTextOff: {') + 80);
    assert.ok(off.includes('SoftPopColors.textSecondary'), off);
  });
});
