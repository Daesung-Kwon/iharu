import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrandAccent, SoftPopColors, SwitchColors } from './theme';

function luminance(hex: string): number {
  const ch = (shift: number) => {
    const unit = ((parseInt(hex.slice(1), 16) >> shift) & 255) / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(16) + 0.7152 * ch(8) + 0.0722 * ch(0);
}
function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const profile = readFileSync(join(process.cwd(), 'src/screens/ProfileScreen.tsx'), 'utf8');

/** The style block that starts at `name: {` in ProfileScreen's StyleSheet. */
function styleBlock(name: string): string {
  const at = profile.indexOf(`  ${name}: {`);
  assert.ok(at >= 0, name);
  return profile.slice(at, profile.indexOf('\n  },', at));
}

describe('SwitchColors', () => {
  it('uses the strong coral for on and a neutral grey for off', () => {
    assert.equal(SwitchColors.onTrack, BrandAccent.strong);
    assert.equal(SwitchColors.thumb, SoftPopColors.white);
  });

  it('keeps the thumb and the track at least 3:1 in both states', () => {
    for (const track of [SwitchColors.onTrack, SwitchColors.offTrack]) {
      assert.ok(contrastRatio(SwitchColors.thumb, track) >= 3, track);
      // The track against the white settings card.
      assert.ok(contrastRatio(SoftPopColors.white, track) >= 3, track);
    }
  });

  it('old look: pale coral track with a coral thumb was below 3:1', () => {
    assert.ok(contrastRatio('#FF6B6B', '#FFB3B3') < 3);
  });

  it('ProfileScreen draws both switches from SwitchColors, not per-state thumbs', () => {
    assert.equal(profile.includes("'#FFB3B3'"), false);
    assert.equal((profile.match(/thumbColor=\{SwitchColors\.thumb\}/g) ?? []).length, 2);
    assert.equal((profile.match(/trackColor=\{\{ false: SwitchColors\.offTrack, true: SwitchColors\.onTrack \}\}/g) ?? []).length, 2);
  });
});

describe('Settings 미리 알림 chips', () => {
  it('are 44pt tall, like the 용돈 chips next to them', () => {
    assert.match(styleBlock('leadChip'), /minHeight: 44/);
    assert.match(styleBlock('rateChip'), /minHeight: 44/);
  });

  it('put ink, not white, on the selected coral fill (white is 2.78:1)', () => {
    assert.ok(contrastRatio(SoftPopColors.white, SoftPopColors.primary) < 4.5);
    assert.ok(contrastRatio(SoftPopColors.text, SoftPopColors.primary) >= 4.5);
    assert.match(styleBlock('leadChipTextActive'), /color: SoftPopColors\.text/);
    assert.equal(styleBlock('leadChipTextActive').includes('SoftPopColors.white'), false);
  });

  it('tell a screen reader which chip is selected', () => {
    assert.match(profile, /accessibilityState=\{\{ selected: leadMinutes === minutes \}\}/);
  });
});
