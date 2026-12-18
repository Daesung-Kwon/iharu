import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const rootDir = join(__dirname, '..', '..');
const todayScreenPath = join(rootDir, 'src', 'screens', 'TodayScreen.tsx');
const scheduleItemCardPath = join(
  rootDir,
  'src',
  'components',
  'ScheduleItemCard.tsx'
);

// ─── Test 1: "내일 준비" (tomorrow-prep) pill uses evening card visual language ───

const todayScreenSrc = readFileSync(todayScreenPath, 'utf-8');

// Slice the `tomorrowPrep === 'link'` block from TodayScreen.tsx
const tomorrowLinkStart = todayScreenSrc.indexOf("tomorrowPrep === 'link'");
assert.notEqual(tomorrowLinkStart, -1, "todayScreen: could not find tomorrowPrep === 'link'");

// Find the closing `)}` of this JSX expression — look for the next block boundary after the start
const blockEndMarker = todayScreenSrc.indexOf(
  ')}\n\n        {tomorrowPrep',
  tomorrowLinkStart + 1
);
assert.notEqual(blockEndMarker, -1, "todayScreen: could not find end of tomorrowPrep === 'link' block");

const tomorrowLinkBlock = todayScreenSrc.slice(tomorrowLinkStart, blockEndMarker);

// ─── Test 2: ScheduleItemCard shows read-only 완료 label on completed badge without wrapping ───

const scheduleItemCardSrc = readFileSync(scheduleItemCardPath, 'utf-8');

// Slice the `scheduleItem.status === 'completed'` block from ScheduleItemCard.tsx
const completedStart = scheduleItemCardSrc.indexOf("scheduleItem.status === 'completed'");
assert.notEqual(completedStart, -1, "scheduleItemCard: could not find scheduleItem.status === 'completed'");

// Find the closing `)}` — look for the next conditional block (next `{`)
const completedEndMarker = scheduleItemCardSrc.indexOf(
  "onRemove &&",
  completedStart + 1
);
assert.notEqual(completedEndMarker, -1, "scheduleItemCard: could not find end of completed block");

const completedBlock = scheduleItemCardSrc.slice(completedStart, completedEndMarker);

// ─── Assertions ───

describe('batchE — regression tests', () => {
  describe('Test 1: tomorrow-prep pill uses evening card visual language', () => {
    it('contains testID="today-tomorrow-link"', () => {
      assert.ok(
        tomorrowLinkBlock.includes('testID="today-tomorrow-link"'),
        'tomorrowPrep link block must contain testID="today-tomorrow-link"'
      );
    });

    it('contains name="nightlight"', () => {
      assert.ok(
        tomorrowLinkBlock.includes('name="nightlight"'),
        'tomorrowPrep link block must contain MaterialIcons name="nightlight"'
      );
    });

    it('contains name="ih-chevron"', () => {
      assert.ok(
        tomorrowLinkBlock.includes('name="ih-chevron"'),
        'tomorrowPrep link block must contain IhIcon name="ih-chevron"'
      );
    });

    it('uses tokens.bg.surface', () => {
      assert.ok(
        tomorrowLinkBlock.includes('tokens.bg.surface'),
        'tomorrowPrep link block must reference tokens.bg.surface'
      );
    });

    it('uses tokens.border.subtle', () => {
      assert.ok(
        tomorrowLinkBlock.includes('tokens.border.subtle'),
        'tomorrowPrep link block must reference tokens.border.subtle'
      );
    });

    it('does NOT contain event-available', () => {
      assert.ok(
        !tomorrowLinkBlock.includes('event-available'),
        'tomorrowPrep link block must NOT contain event-available'
      );
    });
  });

  describe('Test 2: completed badge shows read-only 완료 without wrapping', () => {
    it('contains style={styles.statusBadge}', () => {
      assert.ok(
        completedBlock.includes('style={styles.statusBadge}'),
        'completed block must contain style={styles.statusBadge}'
      );
    });

    it('contains name="check-circle"', () => {
      assert.ok(
        completedBlock.includes('name="check-circle"'),
        'completed block must contain MaterialIcons name="check-circle"'
      );
    });

    it('contains 완료 label', () => {
      assert.ok(
        completedBlock.includes('완료'),
        'completed block must contain 완료 text'
      );
    });

    it('contains numberOfLines={1}', () => {
      assert.ok(
        completedBlock.includes('numberOfLines={1}'),
        'completed block must contain numberOfLines={1}'
      );
    });

    it('does NOT contain Pressable inside the block', () => {
      assert.ok(
        !completedBlock.includes('Pressable'),
        'completed badge block must NOT wrap in Pressable'
      );
    });

    it('does NOT contain TouchableOpacity inside the block', () => {
      assert.ok(
        !completedBlock.includes('TouchableOpacity'),
        'completed badge block must NOT wrap in TouchableOpacity'
      );
    });

    it('file includes flexShrink: 0', () => {
      assert.ok(
        scheduleItemCardSrc.includes('flexShrink: 0'),
        'ScheduleItemCard.tsx file must include flexShrink: 0 in styles'
      );
    });
  });
});
