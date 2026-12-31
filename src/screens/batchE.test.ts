import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const rootDir = join(__dirname, '..', '..');
const tomorrowCardPath = join(rootDir, 'src', 'components', 'today', 'TomorrowPrepCard.tsx');
const scheduleItemCardPath = join(
  rootDir,
  'src',
  'components',
  'ScheduleItemCard.tsx'
);

const tomorrowCardSrc = readFileSync(tomorrowCardPath, 'utf-8');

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
  describe('Test 1: tomorrow-prep card uses the B card visual language', () => {
    it('contains testID="today-tomorrow-prep-card"', () => {
      assert.ok(
        tomorrowCardSrc.includes('testID="today-tomorrow-prep-card"'),
        'TomorrowPrepCard must contain testID="today-tomorrow-prep-card"'
      );
    });

    it('contains name="nightlight"', () => {
      assert.ok(
        tomorrowCardSrc.includes('name="nightlight"'),
        'TomorrowPrepCard must contain MaterialIcons name="nightlight"'
      );
    });

    it('contains name="ih-chevron"', () => {
      assert.ok(
        tomorrowCardSrc.includes('name="ih-chevron"'),
        'TomorrowPrepCard must contain IhIcon name="ih-chevron"'
      );
    });

    it('uses the B card surface', () => {
      assert.ok(
        tomorrowCardSrc.includes('TOMORROW_CARD_SURFACE'),
        'TomorrowPrepCard must reference TOMORROW_CARD_SURFACE'
      );
    });

    it('uses the emphasized border only when emphasized', () => {
      assert.ok(
        tomorrowCardSrc.includes('TOMORROW_CARD_EMPHASIS'),
        'TomorrowPrepCard must reference TOMORROW_CARD_EMPHASIS'
      );
    });

    it('does NOT contain event-available', () => {
      assert.ok(
        !tomorrowCardSrc.includes('event-available'),
        'TomorrowPrepCard must NOT contain event-available'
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
