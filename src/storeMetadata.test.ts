/**
 * In-repo privacy copy. Marketing versions and build numbers are locked by
 * src/versionSync.test.ts against app.json. The checked-in build number stays
 * 8: EAS production uses appVersionSource remote + autoIncrement, so the
 * uploaded build number is the next remote value, not this checked-in 8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const CANONICAL_PRIVACY_URL = 'https://iharu.wodybody.com/privacy.html';
const NO_ADS_POLICY =
  /광고가 없으며, 광고 식별자\(Android 광고 ID, iOS IDFA\)를 사용하거나 추적하지 않습니다/;
const EXPANSION_PURCHASE = /보상 확장 구매 여부는 기기에 저장/;
const EFFECTIVE_DATE_HTML = /<strong>시행일:<\/strong> 2026년 12월 27일/;
const EFFECTIVE_DATE_TEXT = /시행일: 2026년 12월 27일/;
const AD_SDK = /AdMob|app-ads|광고를 표시/;

test('in-app privacy policy stays no-ads', () => {
  const policy = read('src/data/privacy.ts');
  assert.match(policy, NO_ADS_POLICY);
  assert.match(policy, EXPANSION_PURCHASE);
  assert.match(policy, EFFECTIVE_DATE_TEXT);
  assert.doesNotMatch(policy, AD_SDK);
});

test('GitHub Pages privacy page redirects to the canonical public policy', () => {
  const html = read('docs/privacy.html');
  const escaped = CANONICAL_PRIVACY_URL.replace(/\./g, '\\.');
  assert.match(html, new RegExp(`<meta http-equiv="refresh" content="0; url=${escaped}">`));
  assert.match(html, new RegExp(`<link rel="canonical" href="${escaped}">`));
  assert.match(html, new RegExp(`location\\.replace\\("${escaped}"\\)`));
  assert.match(html, new RegExp(`<a href="${escaped}">`));
  assert.doesNotMatch(html, AD_SDK);
  assert.equal(existsSync(join(root, 'docs/app-ads.txt')), false);
  assert.doesNotMatch(read('docs/APP_STORE_LAUNCH_GUIDE.md'), /AdMob 앱 인증/);
});

test('repo public privacy page matches the no-ads in-app policy', () => {
  const html = read('site/privacy.html');
  assert.match(html, NO_ADS_POLICY);
  assert.match(html, EXPANSION_PURCHASE);
  assert.match(html, EFFECTIVE_DATE_HTML);
  assert.doesNotMatch(html, AD_SDK);
  assert.match(html, /https:\/\/iharu\.wodybody\.com\/privacy\.html/);
});

test('canonical public privacy URL still responds', async () => {
  const res = await fetch(CANONICAL_PRIVACY_URL, {
    redirect: 'follow',
    headers: { 'user-agent': 'iharu-store-metadata-test' },
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(res.ok, true, `GET ${CANONICAL_PRIVACY_URL} returned ${res.status}`);
  const html = await res.text();
  assert.match(html, /개인정보처리방침/);
});

test('checked-in Info.plist matches app.json ITSAppUsesNonExemptEncryption', () => {
  const app = JSON.parse(read('app.json'));
  const usesNonExempt = app.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption;
  assert.equal(usesNonExempt, false);
  const token = usesNonExempt ? '<true/>' : '<false/>';
  assert.match(
    read('ios/i/Info.plist'),
    new RegExp(`<key>ITSAppUsesNonExemptEncryption</key>\\s*${token}`),
  );
});
