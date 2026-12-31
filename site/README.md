# i하루 공개 페이지

소개 페이지와 개인정보처리방침의 정적 소스입니다. 프레임워크와 외부 런타임 요청은 없습니다.

- 소개: `site/index.html` → `https://iharu.wodybody.com/`
- 방침: `site/privacy.html` → `https://iharu.wodybody.com/privacy.html`

App Store Connect의 개인정보처리방침 URL과 지원 URL이 `/privacy.html`을 가리키므로 이 경로를 바꾸지 않습니다. `docs/`의 GitHub Pages 리다이렉트도 그대로 둡니다.

## 배포 (이 PR에서는 실행하지 않음)

라이브 사이트는 Vercel 프로젝트 `elonkwons-projects/iharu`가 제공합니다. 소유자가 검토한 뒤에만 배포합니다.

1. Vercel 프로젝트 Root Directory를 `site`로 두거나, `site`를 정적 파일로 올립니다.
2. `/`가 `index.html`, `/privacy.html`이 그대로 열리는지 확인합니다.
3. App Store Connect URL, GitHub Pages 설정, Vercel 도메인은 이 저장소 변경만으로 바꾸지 않습니다.

Android 미리보기 APK QR은 저장소 루트에서 로컬로 만듭니다. 외부 QR API는 쓰지 않습니다.

```bash
node site/scripts/generate-android-qr.mjs
node site/scripts/decode-android-qr.mjs
```

로컬 확인:

```bash
python3 -m http.server 4173 --directory site
```

그다음 `http://127.0.0.1:4173/` 와 `http://127.0.0.1:4173/privacy.html` 을 엽니다.
