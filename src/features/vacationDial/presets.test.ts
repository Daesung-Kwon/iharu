import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ACTIVITIES } from '../../constants/defaultActivities';
import type { Activity } from '../../types';
import {
  VACATION_PRESETS,
  planPresetApplication,
  presetById,
  presetConfirmMessage,
  resolvePresetSlots,
  slotEndTime,
} from './presets';
import { liveStateForSlice, remainingLabel, sliceTimeLabel } from './focus';
import { buildDialModel } from './geometry';

const activities: Activity[] = DEFAULT_ACTIVITIES.map((activity, index) => ({
  ...activity,
  id: `default-${index}`,
  createdAt: '2026-12-24T00:00:00.000Z',
  updatedAt: '2026-12-24T00:00:00.000Z',
}));

describe('vacation presets', () => {
  it('ships three elementary vacation days', () => {
    assert.equal(VACATION_PRESETS.length, 3);
    assert.deepEqual(VACATION_PRESETS.map(p => p.title), [
      '알찬 방학 하루',
      '여유로운 방학',
      '운동 학원 집중',
    ]);
  });

  it('resolves every slot onto existing default activities', () => {
    for (const preset of VACATION_PRESETS) {
      const slots = resolvePresetSlots(preset, activities);
      assert.equal(slots.length, preset.slots.length, preset.id);
      for (const slot of slots) {
        assert.equal(slot.endTime, slotEndTime(slot));
        assert.ok(slot.activity.id.startsWith('default-'));
      }
    }
  });

  it('applies a full preset on an empty day', () => {
    const preset = presetById('full')!;
    const plan = planPresetApplication({
      preset,
      activities,
      existing: [],
      mode: 'replace',
    });
    assert.equal(plan.clearExisting, false);
    assert.equal(plan.slots.length, preset.slots.length);
  });

  it('fills only free slots when the day already has items', () => {
    const preset = presetById('easy')!;
    const plan = planPresetApplication({
      preset,
      activities,
      existing: [{ startTime: '10:00', endTime: '10:30' }],
      mode: 'fill',
    });
    assert.equal(plan.clearExisting, false);
    assert.ok(plan.slots.every(slot => !(slot.startTime < '10:30' && slot.endTime > '10:00')));
    assert.ok(plan.slots.length < preset.slots.length);
  });

  it('replace clears the day before writing the preset', () => {
    const preset = presetById('focus')!;
    const plan = planPresetApplication({
      preset,
      activities,
      existing: [{ startTime: '09:00', endTime: '10:00' }],
      mode: 'replace',
    });
    assert.equal(plan.clearExisting, true);
    assert.equal(plan.slots.length, preset.slots.length);
  });

  it('asks before changing a day that already has schedules', () => {
    assert.ok(presetConfirmMessage('알찬 방학 하루', 0).includes('넣어요'));
    assert.ok(presetConfirmMessage('알찬 방학 하루', 2).includes('이미 일정 2개'));
  });
});

describe('live focus copy', () => {
  it('marks the current slice and counts remaining minutes', () => {
    const model = buildDialModel([
      { id: 'hw', startTime: '09:00', endTime: '09:40', name: '숙제하기', category: 'study' },
    ]);
    const live = liveStateForSlice(model.activities[0], 9 * 60 + 10);
    assert.equal(live.isNow, true);
    assert.equal(live.remainingMin, 30);
    assert.equal(remainingLabel(live.remainingMin), '30분 남음');
    assert.equal(sliceTimeLabel(model.activities[0]), '09:00~09:40');
  });

  it('treats a midnight wrap as current after 22:00 and before 07:00', () => {
    const model = buildDialModel([
      { id: 'sleep', startTime: '22:00', endTime: '07:00', name: '잠자기', category: 'rest' },
    ]);
    assert.equal(liveStateForSlice(model.activities[0], 23 * 60).isNow, true);
    assert.equal(liveStateForSlice(model.activities[0], 3 * 60).isNow, true);
    assert.equal(liveStateForSlice(model.activities[0], 12 * 60).isNow, false);
  });
});
