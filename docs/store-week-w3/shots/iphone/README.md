# W3 store screenshots — iPhone 16 Pro (Dynamic Island medium) (1206×2622)

- Simulator: iPhone 16 Pro (Dynamic Island medium) `C5E5DBDF-D484-4975-B233-F8E2B1195945` (headless `simctl`), status bar 9:41 / full battery
- Pixel size: 1206×2622 (raw `simctl io screenshot`, no overlays), Korean UI
- Binary: `ios/build/sim-release-w3` Release (main @ 0ebc43d)
- Seed: `single` profile via `docs/device-week-w2/materialize_seed.py` (same writer as `apply-seed.sh single`, which is fixed to SE), written to this UDID's AsyncStorage
- Launch args from PR #27: `-initialTab today|plan|activity|settings`, `-openSheet weeklyPromise|rewardExpansion`, `-suppressWeeklyResult 1`
- 06 shows the locked expansion sheet; 구매하기 was never tapped
- Notifications pre-granted headless via `applesimutils --byId <UDID> --bundle com.dailyschedule.app --setPermissions notifications=YES` (no permission alert in frames)
- 6 unique MD5s; not uploaded to App Store Connect

| # | File | Screen |
|---|------|--------|
| 1 | w3-iphone-01-today.png | 오늘 |
| 2 | w3-iphone-02-plan.png | 계획 |
| 3 | w3-iphone-03-activity.png | 활동 관리 |
| 4 | w3-iphone-04-settings-reward.png | 설정 › 보상 약속 |
| 5 | w3-iphone-05-weekly-promise.png | 주간 보상 약속 sheet |
| 6 | w3-iphone-06-expansion.png | 보상 확장 (locked) |
