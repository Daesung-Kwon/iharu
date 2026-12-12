import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COMPLETED_TEXT_OPACITY,
  DEFAULT_THEME,
  FORBIDDEN_COLORS,
  ICON_SIZES,
  KIDS_THEME,
  MOTION,
  SCREEN_THEME_KEY,
  THEME_OPTIONS,
  activityCardFill,
  activityIconColor,
  contrastRatio,
  iconStrokePx,
  motionDuration,
  readScreenTheme,
  slotLabelCollidesWithNow,
  snapIconSize,
  themeById,
  viewBoxStrokeWidth,
  writeScreenTheme,
  type ThemeStorage,
} from './designTokens';

class MemoryStorage implements ThemeStorage {
  values = new Map<string, string>();
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) { this.values.set(key, value); }
}

function near(actual: number, expected: number, slack = 0.06) {
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} vs ${expected}`);
}

describe('default and kids color tokens', () => {
  it('keeps the published WCAG pairs', () => {
    near(contrastRatio('#0F1419', '#FFFFFF'), 18.51);
    near(contrastRatio('#536471', '#FFFFFF'), 6.12);
    near(contrastRatio('#5B6B78', '#FFFFFF'), 5.50);
    near(contrastRatio('#FFFFFF', '#15803D'), 5.02);
    near(contrastRatio('#FFFFFF', '#C2410C'), 5.18);
    near(contrastRatio('#1C1917', '#FFFBF2'), 16.93);
    near(contrastRatio('#57534E', '#FFFBF2'), 7.39);
    near(contrastRatio('#5C5852', '#FFFBF2'), 6.84);
    near(contrastRatio('#2563EB', '#F2F6FE'), 4.77);
    near(contrastRatio('#A16207', '#F9F6F0'), 4.56);
    near(contrastRatio('#868E96', '#F7F9F9'), 3.14);
    near(contrastRatio('#78716C', '#FFFFFF'), 4.80);
  });

  it('holds AA text contrast and non-text contrast on every theme surface', () => {
    for (const theme of [DEFAULT_THEME, KIDS_THEME]) {
      for (const bg of [theme.bg.canvas, theme.bg.surface]) {
        assert.ok(contrastRatio(theme.text.primary, bg) >= 4.5, theme.id);
        assert.ok(contrastRatio(theme.text.secondary, bg) >= 4.5, theme.id);
        assert.ok(contrastRatio(theme.text.muted, bg) >= 4.5, theme.id);
        assert.ok(contrastRatio(theme.control.ring, bg) >= 3, theme.id);
        assert.ok(contrastRatio(theme.status.success, bg) >= 4.5, theme.id);
      }
      assert.ok(contrastRatio(theme.action.onPrimary, theme.action.primary) >= 4.5, theme.id);
      assert.ok(contrastRatio(theme.status.onSuccess, theme.status.success) >= 4.5);
      assert.equal(theme.status.success, '#15803D');
      assert.equal(theme.status.onSuccess, '#FFFFFF');
      assert.equal(COMPLETED_TEXT_OPACITY, 1);
      for (const marker of Object.values(theme.category)) {
        const card = activityCardFill('study', theme) === marker.tint || !theme.tintCards
          ? (theme.tintCards ? marker.tint : theme.bg.surface)
          : marker.tint;
        assert.ok(contrastRatio(marker.ink, card) >= 4.5, `${theme.id} ${marker.ink}`);
        assert.ok(contrastRatio(theme.text.primary, card) >= 4.5);
        assert.ok(contrastRatio(theme.text.secondary, card) >= 4.5);
        assert.ok(contrastRatio(theme.text.muted, card) >= 4.5);
      }
      const dumped = JSON.stringify(theme);
      for (const banned of FORBIDDEN_COLORS) {
        assert.equal(dumped.includes(banned), false, banned);
      }
    }
    assert.equal(DEFAULT_THEME.tintCards, false);
    assert.equal(DEFAULT_THEME.colorIcons, false);
    assert.equal(KIDS_THEME.tintCards, true);
    assert.equal(KIDS_THEME.colorIcons, true);
    assert.equal(activityIconColor('art', DEFAULT_THEME), DEFAULT_THEME.text.primary);
    assert.equal(activityIconColor('art', KIDS_THEME), KIDS_THEME.category.create.ink);
    assert.equal(activityCardFill('play', DEFAULT_THEME), DEFAULT_THEME.bg.surface);
    assert.equal(activityCardFill('play', KIDS_THEME), KIDS_THEME.category.play.tint);
    assert.equal(KIDS_THEME.action.primary, '#C2410C');
    assert.notEqual(KIDS_THEME.action.primary, '#F0565A');
    assert.notEqual(KIDS_THEME.action.primary, '#FF6B6B');
  });
});

describe('screen theme persistence', () => {
  it('stores the choice and falls back to the calm default', async () => {
    const storage = new MemoryStorage();
    assert.equal(await readScreenTheme(storage), 'default');
    assert.equal(themeById(null).id, 'default');
    await writeScreenTheme(storage, 'kids');
    assert.equal(storage.values.get(SCREEN_THEME_KEY), 'kids');
    assert.equal((await readScreenTheme(storage)), 'kids');
    assert.equal(themeById('kids').id, 'kids');
    storage.values.set(SCREEN_THEME_KEY, 'nope');
    assert.equal(await readScreenTheme(storage), 'default');
    const source = readFileSync(join(process.cwd(), 'src/contexts/ThemeContext.tsx'), 'utf8');
    assert.ok(source.includes('SCREEN_THEME_KEY'));
    assert.ok(source.includes('readScreenTheme'));
    assert.ok(source.includes('writeScreenTheme'));
    assert.ok(source.includes('AsyncStorage'));
    assert.deepEqual(THEME_OPTIONS.map(option => option.id), ['default', 'kids']);
  });
});

describe('icon scale, stroke, and Korean labels', () => {
  it('snaps sizes and stroke weights to the constitution scale', () => {
    assert.deepEqual(ICON_SIZES, [16, 20, 24, 32]);
    assert.equal(snapIconSize(11), 16);
    assert.equal(snapIconSize(14), 16);
    assert.equal(snapIconSize(18), 20);
    assert.equal(snapIconSize(22), 24);
    assert.equal(snapIconSize(28), 24);
    assert.equal(snapIconSize(48), 32);
    assert.equal(iconStrokePx(16), 1.75);
    assert.equal(iconStrokePx(20), 2);
    assert.equal(iconStrokePx(24), 2);
    assert.equal(iconStrokePx(32), 2);
    assert.equal(viewBoxStrokeWidth(16), 1.75 * 24 / 16);
    assert.equal(viewBoxStrokeWidth(24), 2);
    assert.equal(viewBoxStrokeWidth(32), 1.5);
    const painter = readFileSync(join(process.cwd(), 'src/components/icons/IhIcon.tsx'), 'utf8');
    assert.ok(painter.includes('fillOpacity'));
    assert.ok(painter.includes('viewBoxStrokeWidth'));
  });

  it('rejects leftover English accessibility labels', () => {
    const root = join(process.cwd(), 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of require('node:fs').readdirSync(dir)) {
        const path = join(dir, name);
        if (require('node:fs').statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.tsx')) files.push(path);
      }
    };
    walk(root);
    const english = /^[A-Za-z][A-Za-z0-9 ._-]*$/;
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/accessibilityLabel="([^"]+)"/g)) {
        if (english.test(match[1])) hits.push(`${file}: ${match[1]}`);
      }
    }
    assert.deepEqual(hits, []);
  });
});

describe('motion and reduce motion', () => {
  it('caps fades at 400ms and drops them when Reduce Motion is on', () => {
    assert.equal(MOTION.enterFadeMs, 400);
    assert.ok(MOTION.enterFadeMs <= MOTION.maxMs);
    assert.equal(motionDuration(280, false), 280);
    assert.equal(motionDuration(800, false), 400);
    assert.equal(motionDuration(400, true), 0);
    assert.equal(motionDuration(0, false), 0);
    const splash = readFileSync(join(process.cwd(), 'src/screens/SplashScreen.tsx'), 'utf8');
    assert.ok(splash.includes('AccessibilityInfo.isReduceMotionEnabled'));
    assert.ok(splash.includes('motionDuration'));
    assert.equal(splash.includes('withRepeat'), false);
    assert.equal(splash.includes('withSequence'), false);
    assert.equal(splash.includes('Animated.spring'), false);
    assert.ok(splash.includes('시작 화면 건너뛰기'));
    const celebration = readFileSync(join(process.cwd(), 'src/components/CelebrationModal.tsx'), 'utf8');
    assert.equal(celebration.includes('Animated.spring'), false);
  });

  it('hides a gutter label only when the now pill would cover it', () => {
    const at = (h: number, m: number) => h * 60 + m;
    assert.equal(slotLabelCollidesWithNow(at(14, 30), at(14, 46)), false);
    assert.equal(slotLabelCollidesWithNow(at(15, 0), at(14, 46)), false);
    assert.equal(slotLabelCollidesWithNow(at(14, 30), at(14, 32)), true);
  });
});
