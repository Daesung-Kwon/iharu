/**
 * Guard against the in-app policy and the public site/privacy.html drifting.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

const effectiveDate = (text: string): string => {
  const match = text.match(/시행일:(?:<\/strong>)?\s*(\d{4}년 \d{1,2}월 \d{1,2}일)/);
  assert.ok(match, '시행일 is missing');
  return match[1];
};

test('in-app policy and site/privacy.html share the same 시행일', () => {
  const app = read('src/data/privacy.ts');
  const site = read('site/privacy.html');
  assert.equal(effectiveDate(app), effectiveDate(site));
  assert.equal(effectiveDate(app), '2026년 12월 27일');
});

test('in-app policy and site/privacy.html drop notice and cloud-sync promises', () => {
  for (const file of ['src/data/privacy.ts', 'site/privacy.html']) {
    const text = read(file);
    assert.doesNotMatch(text, /공지사항/, file);
    assert.doesNotMatch(text, /클라우드 동기화/, file);
  }
});

test('privacy officer name and email stay in one marked block', () => {
  const html = read('site/privacy.html');
  const officer = html.match(/id="privacy-officer"[\s\S]*?<\/article>/);
  assert.ok(officer, 'privacy officer block missing');
  assert.match(officer[0], /daon_daddy \(i하루 개발자\)/);
  assert.match(officer[0], /i\.haru\.dev@gmail\.com/);
  const withoutOfficer = html.replace(officer[0], '');
  assert.doesNotMatch(withoutOfficer, /daon_daddy \(i하루 개발자\)/);
  assert.doesNotMatch(withoutOfficer, /i\.haru\.dev@gmail\.com/);

  const app = read('src/data/privacy.ts');
  assert.match(app, /PRIVACY_OFFICER_NAME = 'daon_daddy \(i하루 개발자\)'/);
  assert.match(app, /PRIVACY_OFFICER_EMAIL = 'i\.haru\.dev@gmail\.com'/);
});
