/**
 * Elementary winter-vacation day presets.
 * Slots use the app's existing activity categories and default names.
 */

import type { Activity, ActivityCategory } from '../../types';
import { fromMinutes } from '../../utils/planList';
import { toMinutes } from '../../utils/timelineLayout';

export type VacationPresetId = 'full' | 'easy' | 'focus';

export type VacationPresetSlot = {
  startTime: string;
  durationMinutes: number;
  category: ActivityCategory;
  name: string;
};

export type VacationPreset = {
  id: VacationPresetId;
  title: string;
  summary: string;
  slots: VacationPresetSlot[];
};

export const VACATION_PRESETS: readonly VacationPreset[] = [
  {
    id: 'full',
    title: '알찬 방학 하루',
    summary: '숙제, 책, 운동, 놀이를 고르게 나눠요',
    slots: [
      { startTime: '08:00', durationMinutes: 30, category: 'meal', name: '간식 먹기' },
      { startTime: '09:00', durationMinutes: 40, category: 'study', name: '숙제하기' },
      { startTime: '10:00', durationMinutes: 30, category: 'reading', name: '책 읽기' },
      { startTime: '11:00', durationMinutes: 40, category: 'exercise', name: '운동하기' },
      { startTime: '12:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '13:00', durationMinutes: 40, category: 'art', name: '그림 그리기' },
      { startTime: '14:00', durationMinutes: 30, category: 'music', name: '음악 연습' },
      { startTime: '15:00', durationMinutes: 60, category: 'play', name: '놀이 시간' },
      { startTime: '16:30', durationMinutes: 30, category: 'reading', name: '책 읽기' },
      { startTime: '18:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '19:30', durationMinutes: 40, category: 'rest', name: '낮잠 자기' },
      { startTime: '21:00', durationMinutes: 30, category: 'reading', name: '책 읽기' },
    ],
  },
  {
    id: 'easy',
    title: '여유로운 방학',
    summary: '쉬는 시간과 놀이를 넉넉히 둬요',
    slots: [
      { startTime: '09:00', durationMinutes: 30, category: 'meal', name: '간식 먹기' },
      { startTime: '10:00', durationMinutes: 30, category: 'reading', name: '책 읽기' },
      { startTime: '11:00', durationMinutes: 90, category: 'play', name: '놀이 시간' },
      { startTime: '13:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '14:00', durationMinutes: 60, category: 'rest', name: '낮잠 자기' },
      { startTime: '15:30', durationMinutes: 40, category: 'art', name: '그림 그리기' },
      { startTime: '17:00', durationMinutes: 60, category: 'play', name: '놀이 시간' },
      { startTime: '19:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '20:30', durationMinutes: 30, category: 'reading', name: '책 읽기' },
    ],
  },
  {
    id: 'focus',
    title: '운동 학원 집중',
    summary: '운동과 공부를 중심으로 짜요',
    slots: [
      { startTime: '08:30', durationMinutes: 30, category: 'meal', name: '간식 먹기' },
      { startTime: '09:30', durationMinutes: 50, category: 'study', name: '숙제하기' },
      { startTime: '10:40', durationMinutes: 40, category: 'exercise', name: '운동하기' },
      { startTime: '12:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '13:00', durationMinutes: 40, category: 'music', name: '음악 연습' },
      { startTime: '14:00', durationMinutes: 50, category: 'study', name: '숙제하기' },
      { startTime: '15:10', durationMinutes: 40, category: 'exercise', name: '운동하기' },
      { startTime: '16:10', durationMinutes: 40, category: 'play', name: '놀이 시간' },
      { startTime: '18:00', durationMinutes: 40, category: 'meal', name: '간식 먹기' },
      { startTime: '19:30', durationMinutes: 30, category: 'reading', name: '책 읽기' },
      { startTime: '21:00', durationMinutes: 30, category: 'rest', name: '낮잠 자기' },
    ],
  },
];

export function presetById(id: string | null | undefined): VacationPreset | null {
  return VACATION_PRESETS.find(preset => preset.id === id) ?? null;
}

export function slotEndTime(slot: VacationPresetSlot): string {
  return fromMinutes(toMinutes(slot.startTime) + slot.durationMinutes);
}

export function resolvePresetActivity(
  slot: VacationPresetSlot,
  activities: Activity[],
): Activity | null {
  const named = activities.find(activity => activity.name === slot.name);
  if (named) return { ...named, durationMinutes: slot.durationMinutes };
  const byCategory = activities.find(activity => activity.category === slot.category);
  if (byCategory) return { ...byCategory, durationMinutes: slot.durationMinutes, name: slot.name };
  return null;
}

export type ResolvedPresetSlot = VacationPresetSlot & {
  activity: Activity;
  endTime: string;
};

export function resolvePresetSlots(
  preset: VacationPreset,
  activities: Activity[],
): ResolvedPresetSlot[] {
  const resolved: ResolvedPresetSlot[] = [];
  for (const slot of preset.slots) {
    const activity = resolvePresetActivity(slot, activities);
    if (!activity) continue;
    resolved.push({ ...slot, activity, endTime: slotEndTime(slot) });
  }
  return resolved;
}

export type PresetApplyMode = 'replace' | 'fill';

export type PresetApplyPlan = {
  mode: PresetApplyMode;
  clearExisting: boolean;
  slots: ResolvedPresetSlot[];
};

/**
 * Empty day: apply every resolved slot.
 * Day with items: fill keeps existing times and skips conflicts; replace clears first.
 */
export function planPresetApplication(params: {
  preset: VacationPreset;
  activities: Activity[];
  existing: { startTime: string; endTime: string }[];
  mode: PresetApplyMode;
}): PresetApplyPlan {
  const slots = resolvePresetSlots(params.preset, params.activities);
  if (params.existing.length === 0 || params.mode === 'replace') {
    return { mode: params.mode, clearExisting: params.existing.length > 0 && params.mode === 'replace', slots };
  }
  const kept = slots.filter(slot => {
    const start = toMinutes(slot.startTime);
    const end = toMinutes(slot.endTime);
    return !params.existing.some(item => start < toMinutes(item.endTime) && end > toMinutes(item.startTime));
  });
  return { mode: 'fill', clearExisting: false, slots: kept };
}

export const PRESET_CONFIRM_TITLE = '방학 하루를 넣을까요?';
export const PRESET_REPLACE = '프리셋으로 바꾸기';
export const PRESET_FILL = '빈 시간에만 넣기';
export const PRESET_CANCEL = '취소';
export const PRESET_APPLY = '이 하루 넣기';

export function presetConfirmMessage(title: string, existingCount: number): string {
  if (existingCount <= 0) return `${title} 일정을 이 날에 넣어요.`;
  return `이 날에 이미 일정 ${existingCount}개가 있어요. 빈 시간에만 넣거나, 프리셋으로 바꿀 수 있어요.`;
}
