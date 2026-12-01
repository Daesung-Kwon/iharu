# W3 store screenshots v2 — fresh main Release (2026-11-06 KST)

Fresh recapture from clean `main` after ASC listing looked stale. Local-only sim packs; **not uploaded to App Store Connect**. ASC may still show older uploads until someone replaces them.

## Provenance
- Git: `main` @ `0ebc43d9fa7cd2cab9aa1a3e44e08dcaa00cd90b` (HEAD == main). App source (`src/`, `ios/`, `app.json`, `package.json`) clean vs HEAD. Tracked dirty only: unrelated `eas.json` ascAppId (not used for this sim build). Untracked docs/shots left in place.
- Binary: `ios/build/sim-release-w3-v2/Build/Products/Release-iphonesimulator/i.app`
- Build: `xcodebuild -workspace ios/i.xcworkspace -scheme i -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath ios/build/sim-release-w3-v2 CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=NO build` → **BUILD SUCCEEDED** 2026-11-06 11:55:18 KST
- Version / build: **1.1.0 (8)** (Info.plist / pbxproj / app.json). FSD “build 11” referred to an uploaded ASC build; local main is 8 — left unchanged.
- `main.jsbundle` SHA256: `1aa341b24e586ab88c014b2b5865a3fee1fbc0648e9a0db37c36523aafbcad91` (Hermes bytecode; differs from prior `sim-release-w3` `b1992cb4…`)
- Sims: iPhone 16 Pro `C5E5DBDF-D484-4975-B233-F8E2B1195945` → **1206×2622** (not 6.9″ 1320×2868). iPad Pro 13-inch (M4) `4DD2D8B9-A684-4327-92AB-E65A773DBBD2` → **2064×2752**. iPhone 17 `6EB78120` never booted. SE pack / `shots/` (v1) untouched.
- Seed: `materialize_seed.py --profile single` into each UDID’s AsyncStorage (same writer as `apply-seed.sh single`, which is SE-hardcoded).
- Launch args (PR #27): `-initialTab today|plan|activity|settings`, `-openSheet weeklyPromise|rewardExpansion`, `-suppressWeeklyResult 1`; `simctl launch --terminate-running-process`; ~14s post-splash wait; status bar 9:41 / full battery.
- Notifications: pre-granted via `applesimutils --byId <UDID> --bundle com.dailyschedule.app --setPermissions notifications=YES` after install (no uninstall after grant). No permission alert in frames. 구매하기 never tapped.
- Alpha: stripped in place to RGB PNG (`hasAlpha: no`); sizes unchanged.

## Files (final post-strip MD5)

### iphone/ — UNIQUE=6, 1206×2622, hasAlpha=no
| File | MD5 |
|------|-----|
| w3-iphone-01-today.png | 8fc9115738d05aa79d9428cf1eb3574c |
| w3-iphone-02-plan.png | be84f0d8349647dc5d4c0ace6f5ba86e |
| w3-iphone-03-activity.png | d7da20b1df1c6213548e56e6fa9a6ca4 |
| w3-iphone-04-settings-reward.png | f6762f2a74dae2ba8a20d0697ef93f01 |
| w3-iphone-05-weekly-promise.png | 9e7278ad2826319c410c01e94d5a812c |
| w3-iphone-06-expansion.png | a5043bf46016db81e394af3fb6d28752 |

### ipad/ — UNIQUE=6, 2064×2752, hasAlpha=no
| File | MD5 |
|------|-----|
| w3-ipad-01-today.png | ce565c60a4af75eace446ab10f8d7a70 |
| w3-ipad-02-plan.png | c47bbf492343934034edb4c1d7ec58be |
| w3-ipad-03-activity.png | dcf913ef3ae886b67bdd848b119f29cc |
| w3-ipad-04-settings-reward.png | b5046fd1ead47b89a8720d8191cb7022 |
| w3-ipad-05-weekly-promise.png | 888e7191f1fad2a4c1139405fadc7ebb |
| w3-ipad-06-expansion.png | 95a758d85caf4db6807f5ab0ad95ecfb |

## Diff vs `docs/store-week-w3/shots/` (v1)
Pre-strip MD5 compared to v1; after alpha-strip all final MD5s differ from v1 even when content matched.

### iPhone
1. **01-today** — Date/seed only: calendar + header **11월 6일 (금)** vs v1 **11월 5일 (수/목)**; same tasks/progress/ice-cream promise UI.
2. **02-plan** — Date only: plan date card **2026년 11월 6일** vs v1 11월 5일; same 2-item list (숙제하기 / 책 읽기).
3. **03-activity** — **Pre-strip pixel-identical to v1**; UI unchanged (grid + content peeking under translucent tab bar).
4. **04-settings-reward** — Near-identical settings/reward UI at 1.1.0; tiny localized pixel delta (small bbox around reward-promise row), no layout/copy change.
5. **05-weekly-promise** — **Pre-strip pixel-identical to v1** (sheet shows 게임 재화 / 80%; free-slot editor; today card still 아이스크림).
6. **06-expansion** — **Pre-strip pixel-identical to v1** (locked 보상 확장 + 구매하기, not tapped).

### iPad
1. **01-today** — Date/seed: **2026년 11월 6일 금요일** vs v1 11월 5일; same progress/tasks/promise.
2. **02-plan** — Date + timeline scroll position (empty mid-day slots); same split activity-list + timeline chrome as v1 (morning seeded blocks above the fold / scrolled off — product default, not a new regression).
3. **03-activity** — Date-independent activity grid; same 8 cards / chrome as v1 pattern (all cards fit above tab bar on 13″ — static shot cannot prove scroll-behind).
4. **04-settings-reward** — Date in status bar + same settings/reward sections at 1.1.0; no meaningful UI/copy change.
5. **05-weekly-promise** — Same weekly-promise sheet pattern as v1 (게임 재화 / 80%); status-bar date only.
6. **06-expansion** — Same locked expansion sheet as v1; status-bar date only.

## QA notes (static visual, 2026-11-06)
- All 12: correct scene, no notification alert, no debug overlays, Korean UI, status bar 9:41.
- iPhone 03: list content visibly continues behind translucent tab bar (간식/낮잠 card tops). **Source** includes U-5b scroll-behind at `0ebc43d`; **static** proof is the peek under the tab bar on iPhone only.
- iPad 03: eight cards fit with empty space above tab bar — **no static proof** of scroll-behind on iPad from this frame.
- iPad 02: timeline shows empty afternoon slots (same class of framing as v1); Today/iPhone Plan confirm seed schedule.
- Version string 1.1.0 visible on Settings frames.
- No commit / push / ASC upload from this pack.
