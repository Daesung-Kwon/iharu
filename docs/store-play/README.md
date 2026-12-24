# Play Store 준비 문서 (1.3.x)

2026-12-24 기준으로 Android / Google Play 출시 준비와 2027 스토어 규정 메모는 이 폴더를 기준으로 한다. 예전 Draft PR #45(`cursor/android-play-readiness`, 기준 1.1.1)의 문서를 현재 `main` 1.3.x에 맞게 다시 썼다.

- [Play Console에서 브라우저로 확인할 항목](./CHECKLIST.md)
- [Data safety 답안 초안](./DATA_SAFETY.md)
- [Families · 대상 연령 · 콘텐츠 선언 초안](./FAMILIES-AND-DECLARATIONS.md)
- [2027 스토어 규정 메모](./COMPLIANCE-2027.md)

이 문서와 Draft PR은 코드·설정·답안 초안만 다룬다. Play Console 변경, App Store Connect 변경, 빌드 제출, 심사 제출, 테스터 모집, 지출, 외부 연락은 하지 않는다. 각각 사용자 승인 카드가 필요하다.

## 이 저장소에서 고정한 것 (1.3.x)

| 항목 | 값 |
| --- | --- |
| `app.json` `expo.version` | `1.3.1` |
| Android package / `applicationId` | `com.iharu.app` |
| `expo-build-properties` Android | `targetSdkVersion` 36, `compileSdkVersion` 36, `minSdkVersion` 24 |
| 광고 ID | `AD_ID` 차단·매니페스트 제거. `google-mobile-ads` 없음 |
| 오버레이 / 정확한 알람 | `SYSTEM_ALERT_WINDOW`, `USE_EXACT_ALARM` 제거. `SCHEDULE_EXACT_ALARM` 선언 |
| 레거시 저장소 | `READ/WRITE_EXTERNAL_STORAGE` `maxSdkVersion="32"` |
| EAS production Android | `app-bundle`, submit track `internal` |
| 보상 확장 SKU | `com.dailyschedule.app.reward_expansion` (`expo-iap`) |

정책 회귀 테스트: `src/playPolicy.test.ts` (T1-B B1–B7).

## 버전 문자열 (참고)

iOS / `app.json`은 `1.3.1`이다. Android `versionName`과 `package.json`은 현재 `1.3.0`이다. 다음 Android 빌드 전에 맞추는 작업은 이 PR 범위가 아니다.

## 2027 규정 (요약)

- iOS 1.3.1 연령 등급: **4+** 저장됨. Location Sharing = **No**, Dating = **No**.
- 중국 본토 배포 규정: **사용자 확인 대기**. 마감 **2027-01-31**. 자세한 선택지는 [COMPLIANCE-2027.md](./COMPLIANCE-2027.md).
- 위치·소셜·AI·광고 SDK: 저장소에서 **0건** 확인.
