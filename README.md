# i하루 (iHaru)

초등학생이 하루 일정을 스스로 세우고, 부모님은 기기 안에서 확인하는 앱입니다.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![React Native](https://img.shields.io/badge/React%20Native-0.81.5-blue.svg)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-54.0.31-black.svg)](https://expo.dev/)

- App Store (iPhone, iPad): https://apps.apple.com/app/id6758513674
- Android APK는 GitHub Releases(https://github.com/Daesung-Kwon/iharu/releases)에서 받을 수 있다(미리보기), Google Play는 내부 테스트 준비 중.
- 소개: https://iharu.wodybody.com/
- 개인정보처리방침: https://iharu.wodybody.com/privacy.html

---

## 소개

i하루는 아이가 오늘 할 일을 보고, 계획을 짜고, 끝낸 일을 체크하는 앱입니다. 계정은 없고, 일정과 설정은 이용자 기기에 저장됩니다.

하단 탭은 **오늘**, **계획**, **활동**, **설정**입니다.

---

## 화면

아래 그림은 App Store 1.3.0 화면입니다. 저장소의 현재 앱 버전은 `app.json` 기준 1.3.1입니다.

### 오늘

오늘 할 일, 다음 활동, 남은 시간, 진행 상황을 봅니다. 끝낸 일은 체크합니다.

![iPhone 오늘 화면](./docs/images/store-1.3.0/iphone-today.webp)

![iPad 오늘 화면](./docs/images/store-1.3.0/ipad-today.webp)

### 내일 준비

자기 전에 내일 할 일을 정해 두면 다음 날 일정이 준비됩니다.

![iPhone 내일 준비 화면](./docs/images/store-1.3.0/iphone-tomorrow.webp)

### 계획

활동을 골라 하루 시간표에 넣고, 끝낸 일은 바로 체크합니다.

![iPhone 계획 화면](./docs/images/store-1.3.0/iphone-plan.webp)

### 활동

자주 하는 활동을 저장하고, 아이에게 맞는 활동만 골라 둡니다.

![iPhone 활동 관리 화면](./docs/images/store-1.3.0/iphone-activities.webp)

### 키즈 컬러

설정에서 화면 테마를 기본 또는 키즈 컬러로 고를 수 있습니다.

![iPhone 키즈 컬러 오늘 화면](./docs/images/store-1.3.0/iphone-kids-today.webp)

---

## 주요 기능

저장소 `main`에 있는 기능만 적었습니다.

### 오늘
- 주간 날짜를 넘기며 그날 일정을 봅니다.
- 다음 활동과 남은 시간, 진행률을 보여 줍니다.
- 할 일을 체크하면 완료로 표시됩니다.

### 계획
- 활동을 골라 시간표에 넣습니다.
- 시간을 탭하거나, 활동을 길게 눌러 고를 수 있습니다.
- 요약과 타임라인 보기가 있습니다.

### 활동
- 활동을 추가하고 수정하고 삭제합니다.
- 이름, 아이콘, 카테고리, 소요 시간을 정합니다.

### 내일 준비
- 내일 할 일을 미리 정해 둡니다.
- 설정에서 매일 저녁 8:30 알림을 켤 수 있습니다.

### 보상과 용돈
- 부모님이 주간 보상 약속을 정합니다. 기본은 주간 약속 1개입니다.
- 보상 확장을 구매하면 약속을 더 둘 수 있습니다. 결제는 App Store가 처리합니다.
- 내일 준비와 할 일 완료에 따라 용돈 기록이 쌓입니다. 앱에서 실제 돈이 오가지는 않습니다.
- 부모님이 설정에서 지급 기록을 남깁니다.

### 알림
- 활동 시작 알림을 켜고 끌 수 있습니다.
- 미리 알림은 정각, 5분 전, 10분 전 중에서 고릅니다.
- 알림은 기기 안의 로컬 알림입니다.

### 설정
- 화면 테마: 기본 (차분한 흑백), 키즈 컬러 (다채로운 색감)
- 앱 아이콘: 낮 해님, 밤 해님
- 설정 잠금: 부모가 정한 4자리 PIN
- 기기 옮기기: 백업 파일 만들기, 백업 파일 불러오기, 데이터 초기화
- 이용약관, 개인정보처리방침, 오픈소스 라이센스

---

## 개인정보

- 일정과 설정은 기기에만 저장되며, 앱 제공자 서버로 보내지 않습니다.
- 계정은 없습니다.
- 직접 만든 백업 파일이나, 켜 둔 기기 백업에도 앱 데이터가 들어 있을 수 있습니다.
- 부모 PIN은 아이의 설정 변경을 막기 위한 잠금이며, 강력한 보안 수단은 아닙니다.

자세한 내용은 [개인정보처리방침](https://iharu.wodybody.com/privacy.html)을 봐 주세요.

---

## 시작하기

### 필수 요구사항

- Node.js 18 이상
- npm
- iOS: Xcode (iPhone / iPad 시뮬레이터)
- Android: Android Studio (개발용 에뮬레이터). 미리보기 APK는 GitHub Releases에서 받을 수 있습니다.

### 설치 및 실행

```bash
git clone https://github.com/Daesung-Kwon/iharu.git
cd iharu
npm install
npm start
npm run ios
npm run android
```

개발 환경 안내는 [docs/](./docs/)를 참고하세요.

### Android APK 설치

1. [최신 GitHub Release](https://github.com/Daesung-Kwon/iharu/releases/latest)에서 `.apk` 파일을 받습니다.
2. 휴대전화에서 출처를 알 수 없는 앱 설치를 허용한 뒤 APK를 엽니다.
3. 이 APK는 나중에 나올 Google Play 버전과 서명이 다릅니다. Play 버전으로 바꾸려면 앱을 지운 뒤 다시 설치해야 하고, 그때 기기 안 데이터가 지워집니다. 먼저 **설정 > 백업**으로 백업해 두세요.
4. 백업 파일에는 부모 PIN이 들어 있으니 다른 사람에게 보내거나 공개된 곳에 두지 마세요.

---

## 프로젝트 구조

```
iharu/
├── src/
│   ├── screens/          # 오늘, 계획, 활동, 설정
│   ├── components/       # 화면 구성 요소
│   ├── navigation/       # 탭 네비게이션
│   ├── contexts/         # 상태 관리
│   ├── services/         # 저장, 알림, 백업, PIN, 결제
│   ├── hooks/            # 레이아웃 등
│   ├── utils/            # 유틸리티
│   ├── constants/        # 색, 아이콘, 설정값
│   ├── data/             # 약관, 개인정보, 라이선스
│   ├── types/            # TypeScript 타입
│   └── dev/              # 개발용 미리보기
├── assets/               # 아이콘, 스플래시
├── docs/                 # 문서와 이미지
├── site/                 # 공개 소개·개인정보 페이지
├── ios/                  # iOS 네이티브 프로젝트
├── android/              # Android 네이티브 프로젝트
├── app.json              # Expo 설정
└── package.json          # 의존성
```

---

## 기술 스택

- **프레임워크**: React Native 0.81.5
- **플랫폼**: Expo SDK 54 (`expo` 54.0.31)
- **언어**: TypeScript
- **상태 관리**: React Context API
- **네비게이션**: React Navigation
- **스타일링**: React Native StyleSheet
- **애니메이션**: React Native Reanimated

---

## 플랫폼

- **iOS**: iPhone + iPad. App Store에서 받을 수 있습니다.
- **Android**: APK는 GitHub Releases(https://github.com/Daesung-Kwon/iharu/releases)에서 받을 수 있다(미리보기). Google Play는 내부 테스트 준비 중.
- compact 레이아웃: 짧은 변 < 768. 자세한 내용은 [docs/MOBILE_EXPANSION.md](./docs/MOBILE_EXPANSION.md)

---

## 기여하기

기여를 환영합니다.

1. 이 저장소를 Fork 합니다.
2. Feature 브랜치를 만듭니다. (`git checkout -b feature/AmazingFeature`)
3. 커밋합니다. (`git commit -m 'Add some AmazingFeature'`)
4. Push 합니다. (`git push origin feature/AmazingFeature`)
5. Pull Request를 엽니다.

자세한 내용은 [CONTRIBUTING.md](./CONTRIBUTING.md)를 참고하세요.

---

## 라이센스

이 프로젝트는 MIT 라이센스를 따릅니다. [LICENSE](./LICENSE)를 참고하세요.

---

## 사용한 오픈소스

- [React Native](https://reactnative.dev/)
- [Expo](https://expo.dev/)
- [React Navigation](https://reactnavigation.org/)
- [date-fns](https://date-fns.org/)

폰트:
- [BMJUA (배달의민족 주아체)](https://github.com/woowabros/Jua) - SIL Open Font License 1.1

전체 목록은 앱 설정의 "오픈소스 라이센스"에서 확인할 수 있습니다.

---

## 연락처

- 이메일: [i.haru.dev@gmail.com](mailto:i.haru.dev@gmail.com)
- 이슈: [GitHub Issues](https://github.com/Daesung-Kwon/iharu/issues)
