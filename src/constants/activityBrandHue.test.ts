import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ActivityBrandHue, activityBrandHue } from './activityIcons';

describe('activity brand hue (Activity tab cards)', () => {
  it('covers the 8 activity colorKeys with the brand-guide tint/ink pairs', () => {
    assert.deepEqual(Object.keys(ActivityBrandHue).sort(), [
      'blue', 'green', 'orange', 'pink', 'purple', 'red', 'teal', 'yellow',
    ]);
    assert.deepEqual(activityBrandHue('blue'), { tint: '#E7F0FF', ink: '#3D7BE0' });
    assert.deepEqual(activityBrandHue('teal'), { tint: '#E0F4F1', ink: '#1A8A7F' });
  });

  it('falls back to purple for an unknown or missing colorKey', () => {
    assert.deepEqual(activityBrandHue('nope'), ActivityBrandHue.purple);
    assert.deepEqual(activityBrandHue(undefined), ActivityBrandHue.purple);
  });

  it('the card is a flat category marker, not a pastel tile', () => {
    const card = readFileSync('src/components/ActivityCard.tsx', 'utf8');
    for (const token of [
      'activityMarker(activity.category, tokens)',
      'ACTIVITY_CARD_GLYPH = 24',
      'ACTIVITY_CARD_RADIUS = 16',
      'backgroundColor: SoftPopColors.white',
      "alignItems: 'flex-start'",
      'borderWidth: 1',
      'width: 4',
    ]) {
      assert.ok(card.includes(token), token);
    }
    assert.equal(card.includes('ActivityMaterialColors'), false);
    assert.equal(card.includes('IconTile'), false);
    assert.equal(readFileSync('src/components/ActivityIcon.tsx', 'utf8').includes('ActivityBrandHue'), false);
  });
});
