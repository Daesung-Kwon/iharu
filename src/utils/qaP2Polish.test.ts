import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PLAN_REMOVE_TOAST,
  PLAN_REMOVE_UNDO,
  PLAN_REMOVE_UNDO_BLOCKED,
} from './planRemoveUndo';

const SRC = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

test('P2-2: plan item remove shows a 되돌리기 undo toast', () => {
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes('PLAN_REMOVE_TOAST'));
  assert.ok(plan.includes('PLAN_REMOVE_UNDO'));
  assert.ok(plan.includes('restoreScheduleItem'));
  assert.ok(plan.includes('<Toast'));
  assert.equal(PLAN_REMOVE_TOAST, '일정을 지웠어요');
  assert.equal(PLAN_REMOVE_UNDO, '되돌리기');
  assert.equal(PLAN_REMOVE_UNDO_BLOCKED.includes('·'), false);
});

test('P2-3: settings lead label is 알림 미리 받기 at section-item size', () => {
  const profile = read('screens/ProfileScreen.tsx');
  assert.ok(profile.includes('알림 미리 받기'));
  assert.equal(profile.includes('미리 알림'), false);
  const lead = profile.slice(profile.indexOf('leadLabel:'));
  assert.match(lead, /fontSize:\s*16/);
  assert.match(lead, /fontWeight:\s*'600'/);
  assert.ok(lead.includes('SoftPopColors.text') || lead.includes('tokens.text.primary'));
});

test('P2-4: child-friendly error copy, no 입력 오류 title', () => {
  const form = read('components/ActivityFormModal.tsx');
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.equal(form.includes('입력 오류'), false);
  assert.equal(form.includes('입력해주세요'), false);
  assert.ok(form.includes('활동 이름을 적어 주세요'));
  assert.ok(form.includes("[{ text: '확인' }]"));
  assert.equal(plan.includes('겹칩니다'), false);
  assert.equal(plan.includes('선택해주세요'), false);
  assert.ok(plan.includes('다른 활동과 시간이 겹쳐요. 다른 시간을 골라 주세요'));
});

test('toast action text stays high-contrast on the dark toast', () => {
  const toast = read('components/Toast.tsx');
  const action = toast.slice(toast.indexOf('action:'));
  assert.equal(action.includes('SoftPopColors.secondary'), false);
  assert.equal(toast.includes('SoftPopColors.secondary'), false);
  assert.match(action, /color:\s*'#FFFFFF'/);
  assert.match(action, /fontWeight:\s*'700'/);
});
