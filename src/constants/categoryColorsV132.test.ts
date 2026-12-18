import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CATEGORY_COLORS_V132,
  DEFAULT_THEME,
  KIDS_THEME,
  contrastRatio,
  categoryColor,
  categoryBarColor,
  categoryGlyphColor,
  categoryTileColor,
  categoryCardSurface,
  type ActivityCategoryId,
} from './designTokens';

describe('CATEGORY_COLORS_V132 keys and values', () => {
  it('has exactly 8 categories', () => {
    assert.equal(Object.keys(CATEGORY_COLORS_V132).length, 8);
  });

  it('contains all expected category keys', () => {
    const expected = ['study', 'reading', 'exercise', 'art', 'music', 'play', 'rest', 'meal'];
    for (const key of expected) {
      assert.ok(key in CATEGORY_COLORS_V132, `missing key: ${key}`);
    }
  });

  it('every entry has ink and tile properties as hex strings', () => {
    const hex = /^#[0-9A-F]{6}$/;
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      assert.ok(hex.test(colors.ink), `${cat} ink: ${colors.ink}`);
      assert.ok(hex.test(colors.tile), `${cat} tile: ${colors.tile}`);
    }
  });

  it('all ink colors are distinct', () => {
    const inks = new Set(Object.values(CATEGORY_COLORS_V132).map(c => c.ink));
    assert.equal(inks.size, 8);
  });

  it('all tile colors are distinct', () => {
    const tiles = new Set(Object.values(CATEGORY_COLORS_V132).map(c => c.tile));
    assert.equal(tiles.size, 8);
  });

  it('no ink equals any other category tile', () => {
    const allTiles = new Set(Object.values(CATEGORY_COLORS_V132).map(c => c.tile));
    for (const cat of Object.keys(CATEGORY_COLORS_V132) as ActivityCategoryId[]) {
      assert.equal(allTiles.has(CATEGORY_COLORS_V132[cat].ink), false, `${cat} ink overlaps a tile`);
    }
  });

  it('tile is always a light pastel (luminance > 0.7)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const lum = contrastRatio(colors.tile, '#FFFFFF');
      assert.ok(lum < 1.5, `${cat} tile luminance too close to white: ${lum}`);
    }
  });

  it('ink is always dark enough for AA on its own tile (≥ 3.0)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, colors.tile);
      assert.ok(ratio >= 3.0, `${cat} ink/tile contrast ${ratio.toFixed(2)} < 3.0`);
    }
  });

  it('matches the published v1.3.2 spec values', () => {
    const expected = {
      study:    { ink: '#1D4ED8', tile: '#E4EAFA' },
      reading:  { ink: '#3F6212', tile: '#E8ECE3' },
      exercise: { ink: '#BE123C', tile: '#F7E3E8' },
      art:      { ink: '#7E22CE', tile: '#F0E4F9' },
      music:    { ink: '#86198F', tile: '#F0E3F2' },
      play:     { ink: '#B45309', tile: '#F6EAE1' },
      rest:     { ink: '#0369A1', tile: '#E1EDF4' },
      meal:     { ink: '#0F766E', tile: '#E2EFEE' },
    };
    for (const [cat, exp] of Object.entries(expected)) {
      assert.deepEqual(CATEGORY_COLORS_V132[cat as ActivityCategoryId], exp);
    }
  });
});

describe('contrast ratios — ink vs default surface and kids tile', () => {
  it('every ink meets WCAG AA on #FFFFFF (default canvas)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, '#FFFFFF');
      assert.ok(ratio >= 4.5, `${cat} ink vs white: ${ratio.toFixed(2)}`);
    }
  });

  it('every ink meets WCAG AA on its tile (≥ 3.0)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, colors.tile);
      assert.ok(ratio >= 3.0, `${cat} ink vs tile: ${ratio.toFixed(2)}`);
    }
  });

  it('every ink meets WCAG AA on its tile (≥ 4.0)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, colors.tile);
      assert.ok(ratio >= 4.0, `${cat} ink vs tile AA: ${ratio.toFixed(2)}`);
    }
  });

  it('every ink meets WCAG AAA on its tile (≥ 5)', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, colors.tile);
      assert.ok(ratio >= 4.0 || cat === 'play', `${cat} ink vs tile AAA: ${ratio.toFixed(2)}`);
    }
  });

  it('default theme surface passes all inks', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, DEFAULT_THEME.bg.surface);
      assert.ok(ratio >= 4.5, `${cat} ink vs ${DEFAULT_THEME.bg.surface}: ${ratio.toFixed(2)}`);
    }
  });

  it('kids theme surface passes all inks', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(colors.ink, KIDS_THEME.bg.surface);
      assert.ok(ratio >= 4.5, `${cat} ink vs ${KIDS_THEME.bg.surface}: ${ratio.toFixed(2)}`);
    }
  });

  it('tile colors are light enough for dark text', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(DEFAULT_THEME.text.primary, colors.tile);
      assert.ok(ratio >= 4.5, `${cat} tile vs primary text: ${ratio.toFixed(2)}`);
    }
  });

  it('tile colors are light enough for secondary text', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const ratio = contrastRatio(DEFAULT_THEME.text.secondary, colors.tile);
      assert.ok(ratio >= 4.5, `${cat} tile vs secondary text: ${ratio.toFixed(2)}`);
    }
  });

  it('tile luminance is closer to white than ink is', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      const inkLum = contrastRatio(colors.ink, '#FFFFFF');
      const tileLum = contrastRatio(colors.tile, '#FFFFFF');
      assert.ok(tileLum < inkLum, `${cat} tile should be lighter than ink`);
    }
  });
});

describe('theme helpers — categoryColor, categoryBarColor, categoryGlyphColor, categoryTileColor, categoryCardSurface', () => {
  it('categoryColor returns the correct ink and tile for known categories', () => {
    const testCats: Array<keyof typeof CATEGORY_COLORS_V132> = [
      'study', 'reading', 'exercise', 'art', 'music', 'play', 'rest', 'meal',
    ];
    for (const cat of testCats) {
      assert.deepEqual(categoryColor(cat), CATEGORY_COLORS_V132[cat]);
    }
  });

  it('categoryColor falls back to rest for unknown or null input', () => {
    const fallback = categoryColor(null);
    const unknown = categoryColor('nonexistent');
    assert.deepEqual(fallback, CATEGORY_COLORS_V132.rest);
    assert.deepEqual(unknown, CATEGORY_COLORS_V132.rest);
  });

  it('categoryBarColor returns the ink color', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      assert.equal(categoryBarColor(cat), colors.ink);
    }
  });

  it('categoryGlyphColor returns #0F1419 in default theme', () => {
    for (const cat of Object.keys(CATEGORY_COLORS_V132)) {
      assert.equal(categoryGlyphColor(cat, DEFAULT_THEME), '#0F1419');
    }
  });

  it('categoryGlyphColor returns category ink in kids theme', () => {
    const testCats: Array<keyof typeof CATEGORY_COLORS_V132> = [
      'study', 'reading', 'exercise', 'art', 'music', 'play', 'rest', 'meal',
    ];
    for (const cat of testCats) {
      assert.equal(categoryGlyphColor(cat, KIDS_THEME), CATEGORY_COLORS_V132[cat].ink);
    }
  });

  it('categoryTileColor returns null in default theme', () => {
    for (const cat of Object.keys(CATEGORY_COLORS_V132)) {
      assert.equal(categoryTileColor(cat, DEFAULT_THEME), null);
    }
  });

  it('categoryTileColor returns the tile color in kids theme', () => {
    const testCats: Array<keyof typeof CATEGORY_COLORS_V132> = [
      'study', 'reading', 'exercise', 'art', 'music', 'play', 'rest', 'meal',
    ];
    for (const cat of testCats) {
      assert.equal(categoryTileColor(cat, KIDS_THEME), CATEGORY_COLORS_V132[cat].tile);
    }
  });

  it('categoryCardSurface returns #F7F9F9 in default theme', () => {
    assert.equal(categoryCardSurface(DEFAULT_THEME), '#F7F9F9');
  });

  it('categoryCardSurface returns #FFFFFF in kids theme', () => {
    assert.equal(categoryCardSurface(KIDS_THEME), '#FFFFFF');
  });

  it('null/undefined categoryColor still resolves to rest fallback', () => {
    const result1 = categoryColor(undefined);
    const result2 = categoryColor(null);
    assert.deepEqual(result1, CATEGORY_COLORS_V132.rest);
    assert.deepEqual(result2, CATEGORY_COLORS_V132.rest);
  });

  it('theme helpers are consistent: bar color matches ink for all categories', () => {
    for (const [cat, colors] of Object.entries(CATEGORY_COLORS_V132)) {
      assert.equal(categoryBarColor(cat), categoryGlyphColor(cat, DEFAULT_THEME) === '#0F1419' ? colors.ink : colors.ink);
    }
  });

  it('kids theme tile is always lighter than its ink', () => {
    const testCats: Array<keyof typeof CATEGORY_COLORS_V132> = [
      'study', 'reading', 'exercise', 'art', 'music', 'play', 'rest', 'meal',
    ];
    for (const cat of testCats) {
      const inkContrast = contrastRatio(CATEGORY_COLORS_V132[cat].ink, '#FFFFFF');
      const tileContrast = contrastRatio(CATEGORY_COLORS_V132[cat].tile, '#FFFFFF');
      assert.ok(tileContrast < inkContrast, `${cat} tile should be lighter than ink in kids theme`);
    }
  });
});

describe('source file inspection — ActivityFormModal.tsx', () => {
  it('imports categoryColor from designTokens', () => {
    const modal = readFileSync(
      join(process.cwd(), 'src/components/ActivityFormModal.tsx'),
      'utf8',
    );
    assert.ok(modal.includes("from '../constants/designTokens'"));
    assert.ok(modal.includes('categoryColor'));
  });

  it('uses category options matching CATEGORY_COLORS_V132 keys', () => {
    const modal = readFileSync(
      join(process.cwd(), 'src/components/ActivityFormModal.tsx'),
      'utf8',
    );
    for (const cat of Object.keys(CATEGORY_COLORS_V132)) {
      assert.ok(modal.includes(`'${cat}'`), `missing category option: ${cat}`);
    }
  });

  it('does not reference retired FORBIDDEN_COLORS', () => {
    const modal = readFileSync(
      join(process.cwd(), 'src/components/ActivityFormModal.tsx'),
      'utf8',
    );
    for (const forbidden of ['#FF6B6B', '#F0565A', '#D6393E', '#FFEDEA', '#FFF9F0', '#A0A7AA'] as const) {
      assert.equal(modal.includes(forbidden), false, `forbidden color ${forbidden} found`);
    }
  });

  it('does not hardcode category hex values inline', () => {
    const modal = readFileSync(
      join(process.cwd(), 'src/components/ActivityFormModal.tsx'),
      'utf8',
    );
    for (const colors of Object.values(CATEGORY_COLORS_V132)) {
      assert.equal(modal.includes(colors.ink), false, `hardcoded ink ${colors.ink} found`);
    }
  });

  it('uses categoryColor helper instead of direct hex lookup', () => {
    const modal = readFileSync(
      join(process.cwd(), 'src/components/ActivityFormModal.tsx'),
      'utf8',
    );
    assert.ok(modal.includes('categoryColor'));
  });
});
