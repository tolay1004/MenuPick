# MenuPick — 오늘 뭐 먹지? 메뉴 추천 사이트

예산·맛·식사 상황·기분을 고르면 **TOP3 메뉴와 추천 이유**를 알려주는 메뉴 추천 사이트입니다.
메뉴 카드(kcal·가성비)를 PNG로 저장하고, 꿀조합과 AI 말투(4종)를 고를 수 있습니다.
레시피 페이지(cookingmama.com)의 파스텔 핑크 점선 디자인을 참고했습니다.

- 배포 주소: https://menupick-black.vercel.app
- 외부 AI 모델은 사용하지 않습니다. 추천은 규칙 기반 점수 계산입니다.
- 열량·가격·포만감은 **예시값**이며 실제 매장 정보가 아닙니다.

## 기능

| 영역 | 내용 |
|---|---|
| 메뉴 고르기 | 예산 / 카테고리 / 맛(복수) / 식사 상황 / 기분 → TOP3 추천, 추천 이유, 가성비·열량 막대 |
| 메뉴 DB | 이름·맛·설명 검색, 카테고리 필터, 9개씩 페이지 번호 버튼 |
| 꿀조합 | 메인 + 사이드 + 음료 조합, 상황별 필터 |
| kcal·가성비 카드 | 카드 미리보기, PNG 저장 |
| AI 말투 | 친절한 요리사 / 츤데레 셰프 / 발랄 마스코트 / 담백한 분석가 |
| 게시판 | 공지·안내 열람, 메뉴 제안 (로컬 서버에서만 접수) |
| 관리자 | 로컬 서버에서 텍스트·메뉴·디자인·게시판을 편집하고 검수 → 승인 → 게시 |

## 실행 방법

### 로컬 서버 (편집·저장 모두 가능)

요구 사항: Node.js 22.13 이상. 외부 npm 패키지는 없습니다.

```powershell
cd C:\Antigravity\MenuPick
$env:ADMIN_PASSWORD = "8자-이상-비밀번호"   # 최초 실행 시에만 사용
npm start
```

- 사용자 사이트: http://localhost:3000/
- 관리자: http://localhost:3000/admin/ (아이디 `admin`)
- 최초 실행 시 `data/menupickai.db` 가 생성됩니다. `ADMIN_PASSWORD` 를 지정하지 않으면 임시 비밀번호가 콘솔에 한 번 출력됩니다.
- 설정은 `.env` 파일에 적습니다 (`.env.example` 참고). `.env` 와 `data/` 는 GitHub에 올리지 않습니다.

### Vercel (정적 배포)

Vercel에서는 `public/` 을 정적 사이트로 서빙하고, `api/` 의 서버리스 함수가 시드 데이터(`server/seed-data.js`)로 응답합니다.

- 추천·메뉴 DB·꿀조합·게시글 조회는 동작합니다.
- **관리자 편집과 메뉴 제안 저장은 동작하지 않습니다.** 저장소(SQLite)를 쓰는 기능이라 로컬 서버에서만 가능합니다.
- 제안 API(`/api/suggestions`)는 503을 반환합니다.

## 폴더 구조

```
MenuPick/
├─ api/                      Vercel 서버리스 함수 (site, recommend, posts, suggestions)
├─ public/                   사용자 사이트 (정적)
│  ├─ index.html
│  ├─ css/style.css          디자인 (CSS 변수 기반)
│  └─ js/app.js              섹션 렌더링, 추천 요청, 카드 생성
├─ admin/                    관리자 페이지 (로컬 서버 전용)
├─ server/
│  ├─ index.js               로컬 HTTP 서버 (정적 파일 + API)
│  ├─ routes.js              REST API
│  ├─ cms.js · auth.js · db.js · backup.js   콘텐츠 승인, 인증, DB, 백업
│  ├─ recommend.js           추천 점수 엔진 (규칙 기반)
│  ├─ options.js             카테고리·맛·상황·기분 상수 (서버·Vercel 공용)
│  ├─ static-site.js         Vercel용 시드 데이터 응답 계층
│  └─ seed-data.js           기본 콘텐츠 (메뉴 26개, 꿀조합, 말투, 테마)
├─ docs/                     관리자 가이드, DB, 배포, 버전 문서
├─ tests/                    API·브라우저 점검 스크립트
└─ vercel.json               Vercel 설정 (outputDirectory: public)
```

## 추천 방식

- 점수 = 맛 일치(+2/개) + 식사 상황 일치(+3) + 기분 일치(+2) + 가성비/20 + 다이어트 시 열량 보정(±2)
- 예산·카테고리는 하드 필터입니다. 후보가 3개 미만이면 조건을 자동으로 완화하고 화면에 안내합니다.
- 가성비 점수(0~100) = 포만감(1~5) × 12 + max(0, (20,000 − 가격) ÷ 1,000 × 2)

## 테스트

서버를 테스트 DB로 띄운 뒤 실행합니다 (테스트는 데이터를 변경합니다).

```powershell
$env:PORT=3100; $env:DATA_DIR=".\data-test"; $env:ADMIN_PASSWORD="TestPass1234"; npm start
npm run test:api
npm run test:e2e
```

## 라이선스

내부 프로젝트용 (`UNLICENSED`). 로고 이미지와 음식 데이터의 사용 권한은 소유자에게 확인하세요.
