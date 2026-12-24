# 2027 스토어 규정 메모 (1.3.x)

작성일: 2026-12-24 (Asia/Seoul). 이 문서는 상태 기록과 선택지 초안이다. App Store Connect·Play Console 입력, 판매 국가 변경, 제출은 하지 않는다. 변경은 사용자 승인 뒤에만 한다.

## iOS 연령 등급

iOS **1.3.1** 연령 등급은 **4+**로 저장되어 있다.

| 신규 항목 | 저장된 답 | 근거 |
| --- | --- | --- |
| Location Sharing (Shared Location) | **No** | 위치 기능·위치 공유 없음 |
| Dating (Dating and Relationships) | **No** | 계정·소셜·채팅·UGC·가상 동반자 없음 |

Apple 공식 안내는 신규 연령 등급 선언을 **2027-01-12**까지 요구한다. ASC 화면 표기는 2027-01-15였다. 이미 4+ / No / No로 저장된 상태를 유지한다.

## 중국 본토 배포

마감: **2027-01-31**. 중국 본토 배포가 켜져 있으면 AIGC·보안평가 선언이 필요하고, 검증되지 않으면 중국 본토에서만 제공이 중단될 수 있다.

**결정 상태: 사용자 확인 대기.** 2027-01-31 전에 아래 중 하나를 고른다.

| 선택 | 내용 | 메모 |
| --- | --- | --- |
| ① 중국 유지 + 비대상 선언 | App Compliance에 AIGC = No, 보안평가 해당 없음(No) | i하루는 AI 생성·합성, AI 콘텐츠 배포, E2E 암호화 메신저 기능이 없다. 다만 ICP 备案 요구가 나중에 남을 수 있다 |
| ② 중국 본토 배포 해제 | 판매 국가에서 중국 본토만 해제 | 한국 포함 나머지 국가는 유지. 중국어 현지화가 없어 제품 적합성도 낮다. FSD 권고안이며 **최종 결정은 사용자** |

이 PR은 어느 쪽도 실행하지 않는다.

## SDK 점검 (2026-12-24, 현재 `main` 1.3.x)

위치·소셜·AI·광고 SDK는 **0건**이다.

- `package.json` dependencies에 `expo-location`, `react-native-maps`, Firebase, Sentry, FBSDK, OpenAI, Anthropic, `google-mobile-ads` 없음
- `package-lock.json` 전이 의존성에서도 동일 계열 0건
- `src/`에 `expo-location` / geolocation / latitude 사용 없음
- iOS `Info.plist`에 위치·카메라·연락처·마이크·추적 UsageDescription 없음
- iOS `PrivacyInfo.xcprivacy`: `NSPrivacyTracking=false`, 수집 데이터 유형 빈 배열
- Android 매니페스트: 위치 권한 없음. `AD_ID`는 `tools:node="remove"`

개인정보처리방침 URL: https://iharu.wodybody.com/privacy.html

## Play 쪽 남은 일 (이 PR 밖)

- 개인 계정 비공개 테스트 12명 × 14일 (Console 확인 필요)
- Data safety / Families / 콘텐츠 등급 입력 (초안은 이 폴더)
- 프로덕션 AAB의 target 36, Billing Library 8+ 확인 (빌드 승인 후)
- Android `versionName` `1.3.0` → `1.3.1` 정렬 (다음 Android 빌드 전)
