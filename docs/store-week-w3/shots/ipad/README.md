# W3 store screenshots — iPad Pro 13-inch (M4) (2064×2752)

- Simulator: iPad Pro 13-inch (M4) `4DD2D8B9-A684-4327-92AB-E65A773DBBD2` (headless `simctl`), status bar 9:41 / full battery
- Pixel size: 2064×2752 (raw `simctl io screenshot`, no overlays), Korean UI
- Binary: `ios/build/sim-release-w3` Release (main @ 0ebc43d)
- Seed: `single` profile via `docs/device-week-w2/materialize_seed.py` (same writer as `apply-seed.sh single`, which is fixed to SE), written to this UDID's AsyncStorage
- Launch args from PR #27: `-initialTab today|plan|activity|settings`, `-openSheet weeklyPromise|rewardExpansion`, `-suppressWeeklyResult 1`
- 06 shows the locked expansion sheet; 구매하기 was never tapped
- Notifications pre-granted headless via `applesimutils --byId <UDID> --bundle com.dailyschedule.app --setPermissions notifications=YES` (no permission alert in frames)
- 6 unique MD5s; not uploaded to App Store Connect

| # | File | Screen |
|---|------|--------|
| 1 | w3-ipad-01-today.png | 오늘 |
| 2 | w3-ipad-02-plan.png | 계획 |
| 3 | w3-ipad-03-activity.png | 활동 관리 |
| 4 | w3-ipad-04-settings-reward.png | 설정 › 보상 약속 |
| 5 | w3-ipad-05-weekly-promise.png | 주간 보상 약속 sheet |
| 6 | w3-ipad-06-expansion.png | 보상 확장 (locked) |
