import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BrandAccent, LateStatus, SheetChrome, SoftPopColors, TabBarColors } from './theme';
import { DEFAULT_THEME, contrastRatio } from './designTokens';

describe('default theme aliases', () => {
  it('maps the shared palette onto the constitution default tokens', () => {
    assert.equal(SoftPopColors.background, DEFAULT_THEME.bg.canvas);
    assert.equal(SoftPopColors.background, '#FFFFFF');
    assert.equal(SoftPopColors.primary, '#0F1419');
    assert.equal(SoftPopColors.text, '#0F1419');
    assert.equal(SoftPopColors.textSecondary, '#536471');
    assert.equal(SoftPopColors.complete, '#15803D');
    assert.equal(SoftPopColors.completeSurface, '#F7F9F9');
    assert.equal(BrandAccent.strong, '#0F1419');
    assert.equal(BrandAccent.text, '#0F1419');
    assert.equal(BrandAccent.soft, '#E3E5E5');
    assert.notEqual(SoftPopColors.partial, SoftPopColors.primary);
    assert.notEqual(SoftPopColors.partial, SoftPopColors.complete);
  });
});

describe('LateStatus', () => {
  it('uses the warning ink on a flat surface, not coral or red', () => {
    assert.equal(LateStatus.text, '#B45309');
    assert.equal(LateStatus.icon, '#B45309');
    assert.equal(LateStatus.soft, '#F7F9F9');
    for (const color of [LateStatus.text, LateStatus.icon, LateStatus.soft]) {
      assert.notEqual(color, SoftPopColors.error);
      assert.notEqual(color, '#FF6B6B');
      assert.notEqual(color, '#F0565A');
    }
    assert.ok(contrastRatio(LateStatus.text, LateStatus.soft) >= 4.5);
  });
});

describe('TabBarColors', () => {
  it('docks an opaque bar and keeps active ink on the canvas', () => {
    assert.equal(TabBarColors.bar, '#FFFFFF');
    assert.equal(TabBarColors.barAndroid, TabBarColors.bar);
    assert.equal(TabBarColors.activeIcon, '#0F1419');
    assert.equal(TabBarColors.activeLabel, '#0F1419');
    assert.equal(TabBarColors.inactive, '#536471');
    assert.equal(TabBarColors.bar.includes('rgba'), false);
    assert.ok(contrastRatio(TabBarColors.activeLabel, TabBarColors.bar) >= 4.5);
    assert.ok(contrastRatio(TabBarColors.inactive, TabBarColors.bar) >= 4.5);
    assert.ok(contrastRatio('#FF6B6B', '#FFEDEA') < 3);
  });
});

describe('SheetChrome', () => {
  it('uses one sheet radius, scrim, and 16pt inset', () => {
    assert.equal(SheetChrome.radius, 20);
    assert.equal(SheetChrome.backdrop, 'rgba(0, 0, 0, 0.5)');
    assert.equal(SheetChrome.paddingHorizontal, 16);
    assert.equal(SheetChrome.paddingTop, 16);
  });
});
