import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { modalSheetKeyboardInset } from './sheetKeyboard';

const sheet = readFileSync(join(__dirname, '..', 'components', 'WeeklyPromiseSheet.tsx'), 'utf8');

describe('modalSheetKeyboardInset', () => {
  it('lifts an Android modal sheet by the IME height plus the system bar the event omitted', () => {
    // Pixel 7: keyboardDidShow height, then the gesture-nav inset.
    assert.equal(modalSheetKeyboardInset('android', 312, 24), 336);
    assert.equal(modalSheetKeyboardInset('android', 280, 48), 328);
    assert.equal(modalSheetKeyboardInset('android', 300, 0), 300);
  });

  it('ignores a closed, negative, or non-finite keyboard', () => {
    assert.equal(modalSheetKeyboardInset('android', 0, 24), 0);
    assert.equal(modalSheetKeyboardInset('android', -40, 24), 0);
    assert.equal(modalSheetKeyboardInset('android', Number.NaN, 24), 0);
    assert.equal(modalSheetKeyboardInset('android', Number.POSITIVE_INFINITY, 24), 0);
    assert.equal(modalSheetKeyboardInset('android', 200, Number.NaN), 200);
    assert.equal(modalSheetKeyboardInset('android', 200, -8), 200);
  });

  it('stays at 0 on iOS so KeyboardAvoidingView is not applied twice', () => {
    assert.equal(modalSheetKeyboardInset('ios', 336, 34), 0);
    assert.equal(modalSheetKeyboardInset('ios', 0, 0), 0);
    assert.equal(modalSheetKeyboardInset('web', 300, 0), 0);
  });
});

describe('WeeklyPromiseSheet keyboard wiring', () => {
  it('gives the sheet that holds 저장 the Android keyboard inset, and leaves iOS on padding', () => {
    assert.match(sheet, /<Modal visible=\{visible\} transparent animationType="slide"/);
    assert.match(sheet, /behavior=\{Platform\.OS === 'ios' \? 'padding' : undefined\}/);
    assert.match(
      sheet,
      /modalSheetKeyboardInset\(\s*Platform\.OS,\s*keyboardHeight,\s*insets\.bottom,?\)/,
    );
    assert.match(sheet, /marginBottom: keyboardInset/);
    assert.match(sheet, /keyboardShouldPersistTaps="handled"/);

    // The lifted sheet renders FormBody. On Android that body scrolls with
    // keyboardShouldPersistTaps so 저장 receives the tap; iOS returns the
    // plain form and keeps KeyboardAvoidingView as the only lift.
    const frame = sheet.indexOf('sheetFrameStyle(insets.bottom)');
    const lifted = sheet.indexOf('marginBottom: keyboardInset');
    const form = sheet.indexOf('<FormBody');
    const end = sheet.indexOf('</KeyboardAvoidingView>');
    assert.ok(frame > 0 && lifted > frame && form > lifted && end > form);
    assert.match(sheet, /if \(Platform\.OS !== 'android'\) return <PromiseForm \{\.\.\.props\} \/>;/);
    const androidBody = sheet.slice(sheet.indexOf('function FormBody'));
    assert.match(androidBody, /keyboardShouldPersistTaps="handled"/);
    assert.match(androidBody, /<PromiseForm \{\.\.\.props\} \/>/);
    assert.ok(sheet.indexOf('>저장</Text>') > sheet.indexOf('function PromiseForm'));

    // The inset is the only Android lift. Do not also turn KAV padding on,
    // or a device that does resize would move the sheet twice.
    assert.equal(sheet.includes("behavior=\"padding\""), false);
    assert.equal(sheet.includes("Platform.OS === 'android' ? 'padding'"), false);
  });
});
