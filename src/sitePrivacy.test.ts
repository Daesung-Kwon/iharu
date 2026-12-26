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
  assert.equal(effectiveDate(app), '2026년 12월 26일');
});

test('in-app policy and site/privacy.html drop notice and cloud-sync promises', () => {
  for (const file of ['src/data/privacy.ts', 'site/privacy.html']) {
    const text = read(file);
    assert.doesNotMatch(text, /공지사항/, file);
    assert.doesNotMatch(text, /클라우드 동기화/, file);
  }
});

const LEGAL_CLAUSES = [
  '앱 제공자는 이용자의 개인정보를 국외로 제공하거나, 국외 업체에 처리를 맡기거나, 국외 서버에 보관하지 않습니다.',
  '이용자가 iCloud 백업 또는 Google 백업을 켜 두면, 이용자가 선택한 Apple 또는 Google의 백업 서비스에 앱 데이터가 포함될 수 있고 국외 서버에 보관될 수 있습니다. 이는 이용자와 Apple 또는 Google 사이의 서비스 이용에 따른 것이며, 보관 위치와 방식은 각 사업자의 정책을 따릅니다. 백업을 원하지 않으면 기기 설정에서 해당 백업을 끌 수 있습니다.',
  'i하루는 아이에게 이름, 계정, 연락처를 묻지 않습니다. 부모님이 적은 활동과 일정, 아이가 적은 내용은 모두 기기 안에만 저장되고, 앱을 만든 사람에게 보내지 않습니다. 부모님(법정대리인)은 아이를 대신해 앱 안의 내용을 보고, 고치고, 지울 수 있습니다. 궁금한 점은 아래 개인정보 보호책임자에게 물어보실 수 있습니다. 활동 이름이나 일정에 아이의 이름 같은 개인정보를 적을 수도 있으니, 백업 파일을 다른 사람에게 보낼 때는 주의해 주세요.',
  '만 14세 미만 아동의 법정대리인은 아동을 대신해 위 권리를 행사할 수 있습니다.',
  '이용자는 개인정보 보호책임자에게 열람, 정정, 삭제, 처리정지를 요청할 수 있습니다. 앱 제공자는 이용자의 앱 데이터를 가지고 있지 않으므로, 기기에 저장된 데이터는 이용자가 앱 안에서 직접 처리합니다. 이메일 문의로 받은 정보는 요청에 따라 처리하고 결과를 알려 드립니다.',
  '앱에서 삭제하거나 초기화한 데이터는 기기에서 지워지며 앱이 따로 보관하지 않습니다. 앱 제공자는 이용자의 앱 데이터를 서버에 보관하지 않으므로 따로 파기할 데이터가 없습니다. 이메일 문의로 받은 정보는 문의 처리가 끝나면 지체 없이 삭제합니다.',
  '다만 이용자가 이메일로 문의하면 이메일 주소와 문의 내용을 받게 되며, 문의에 답하는 데에만 사용합니다.',
  '부모 설정 PIN은 암호화하지 않고 기기에 저장하며, 현재 백업 파일에도 평문으로 들어 있습니다. PIN은 아이의 설정 변경을 막기 위한 잠금이며, 강력한 보안 수단은 아닙니다.',
  '보상 확장 구매의 결제는 iOS에서는 App Store가, Android에서는 Google Play가 처리합니다. 앱 제공자는 카드 번호 등 결제 정보를 받지 않습니다.',
  '이 과정에서 Apple 서버는 접속에 필요한 IP 주소 등을 받을 수 있으며, 이는 Apple의 개인정보 처리방침을 따릅니다.',
  '이 웹페이지를 호스팅하는 Vercel은 서비스 운영을 위해 접속 기록(IP 주소, 접속 시각 등)을 처리할 수 있으며, 이는 Vercel의 개인정보 처리방침을 따릅니다.',
];

test('in-app policy and site/privacy.html keep the reviewed legal clauses', () => {
  for (const file of ['src/data/privacy.ts', 'site/privacy.html']) {
    const text = read(file);
    for (const clause of LEGAL_CLAUSES) {
      assert.equal(text.includes(clause), true, `${file} missing: ${clause}`);
    }
  }
});

test('privacy pages drop the temporary officer note and banned safety phrases', () => {
  for (const file of ['src/data/privacy.ts', 'site/privacy.html']) {
    const text = read(file);
    assert.doesNotMatch(text, /swap-note/, file);
    assert.doesNotMatch(text, /임시 표기/, file);
    assert.doesNotMatch(text, /안전하게 보호/, file);
    assert.doesNotMatch(text, /암호화 보관/, file);
    assert.doesNotMatch(text, /국외로 이전하지 않습니다/, file);
  }
});

test('privacy officer label and email stay in one marked block', () => {
  const html = read('site/privacy.html');
  const officer = html.match(/id="privacy-officer"[\s\S]*?<\/article>/);
  assert.ok(officer, 'privacy officer block missing');
  assert.match(officer[0], /담당: i하루 개인정보 보호 담당/);
  assert.match(officer[0], /이메일: <a href="mailto:i\.haru\.dev@gmail\.com">i\.haru\.dev@gmail\.com<\/a>/);
  assert.doesNotMatch(officer[0], /daon_daddy/);
  assert.doesNotMatch(officer[0], /성명:/);
  const withoutOfficer = html.replace(officer[0], '');
  assert.doesNotMatch(withoutOfficer, /i하루 개인정보 보호 담당/);
  assert.doesNotMatch(withoutOfficer, /i\.haru\.dev@gmail\.com/);

  const app = read('src/data/privacy.ts');
  assert.match(app, /PRIVACY_OFFICER_NAME = 'i하루 개인정보 보호 담당'/);
  assert.match(app, /PRIVACY_OFFICER_EMAIL = 'i\.haru\.dev@gmail\.com'/);
  assert.match(app, /담당: \$\{PRIVACY_OFFICER_NAME\}/);
  assert.doesNotMatch(app, /daon_daddy/);
});
