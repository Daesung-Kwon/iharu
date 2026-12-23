import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

/** The permission-denied branch inside ProfileScreen's notification master toggle. */
function deniedBranch(): string {
  const src = read('src/screens/ProfileScreen.tsx');
  const start = src.indexOf('const handleNotificationToggle');
  assert.ok(start > 0, 'handleNotificationToggle');
  const end = src.indexOf('const handlePlanAheadToggle', start);
  const handler = src.slice(start, end > start ? end : undefined);
  const denied = handler.indexOf('if (!hasPermission)');
  assert.ok(denied > 0, 'permission denied branch');
  const ret = handler.indexOf('return;', denied);
  assert.ok(ret > denied, 'early return after denial');
  return handler.slice(denied, ret + 'return;'.length);
}

test('settings notification denial offers a cancel button', () => {
  assert.match(deniedBranch(), /\{\s*text:\s*'취소',\s*style:\s*'cancel'\s*\}/);
});

test('settings notification denial offers 설정 열기 wired to Linking.openSettings()', () => {
  assert.match(deniedBranch(), /\{\s*text:\s*'설정 열기',\s*onPress:\s*\(\)\s*=>\s*Linking\.openSettings\(\)\s*\}/);
  assert.match(read('src/screens/ProfileScreen.tsx'), /import \{[^}]*\bLinking\b[^}]*\} from 'react-native'/);
});

test('settings notification denial copy matches the Today tab alert', () => {
  const branch = deniedBranch();
  assert.ok(branch.includes("'알림 권한 필요'"));
  assert.ok(branch.includes("'알림을 사용하려면 설정에서 권한을 허용해주세요.'"));
  assert.equal(branch.includes('알림을 사용하려면 알림 권한이 필요합니다.'), false);
  const today = read('src/screens/TodayScreen.tsx');
  assert.ok(today.includes("'알림을 사용하려면 설정에서 권한을 허용해주세요.'"));
});

test('settings notification denial returns early without enabling notifications', () => {
  const branch = deniedBranch();
  assert.ok(branch.trimEnd().endsWith('return;'));
  assert.equal(branch.includes('setNotificationEnabled(true)'), false);
  assert.equal(branch.includes('saveNotificationsMasterEnabled(true)'), false);
});
