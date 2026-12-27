# 스크린 퍼팅 연습

스마트폰용 퍼팅 위치 연습·계산 PWA. 빌드 과정, 외부 라이브러리, 서버가 없습니다.
공식은 `컵 수 ÷ 남은 거리(m)`, 한 클럽 = 6컵입니다. 사용자 지정 학습 기준이며 제조사가 검증한 값이 아닙니다.

## 구조

| 파일 | 역할 |
|---|---|
| `docs/js/calc.js` | 공식, 클럽 환산, 채점, 난이도, 문제 생성 (화면과 무관) |
| `docs/js/store.js` | 학습 기록 저장 (LocalStorage 키 `screen-putting:v1`, 변경 금지) |
| `docs/js/mat.js` | 매트 SVG. 네 화면이 공유 |
| `docs/js/app.js` | 화면과 입력 연결 |
| `docs/sw.js` | 오프라인 캐시 |

난이도 범위와 허용 오차(±0.15칸)는 `calc.js` 위쪽에서 바꿉니다.

## 수정 후 배포

1. `docs/`의 파일을 고칩니다.
2. `npm test` 전에 `npm run release`를 실행합니다. sw.js 버전이 갱신되어야 설치된 앱이 새 파일을 받습니다.
3. main 브랜치에 올립니다. GitHub Pages가 `docs/` 폴더를 자동으로 배포합니다.

설치된 앱은 인터넷이 연결된 상태로 한 번 열면 새 버전을 받고, 그다음 실행부터 적용됩니다.

## 테스트

- `npm test`: 계산·문제 생성·저장
- `npm i -D playwright && npx playwright install chromium && npm run e2e`: 실제 브라우저의 터치·드래그·오프라인·화면 잘림

## 홈 화면 설치

- 갤럭시: Chrome 메뉴 → 홈 화면에 추가(앱 설치)
- 아이폰: Safari 공유 버튼 → 홈 화면에 추가

아이폰은 Safari와 홈 화면 앱의 기록이 따로 저장되므로 설치한 뒤 연습을 시작하세요.
