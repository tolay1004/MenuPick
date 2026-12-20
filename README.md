# MenuPick — 오늘 뭐 먹지? 메뉴 추천 사이트

예산·맛·식사 상황·기분을 고르면 **TOP3 메뉴와 추천 이유**를 알려주는 메뉴 추천 웹사이트입니다.
이용자가 **메뉴와 꿀조합을 직접 제안**할 수 있고, 관리자가 승인하면 사이트에 공개됩니다.

- 추천 방식: 외부 AI 모델을 쓰지 않는 규칙 기반 점수 계산입니다.
- 가격·열량·포만감은 **예시값**이며 실제 매장 정보가 아닙니다.
- 외부 npm 패키지가 **없습니다**. Node.js 내장 모듈만 사용하므로 `npm install`이 필요 없습니다.

## 기능

| 영역 | 내용 |
|---|---|
| 메뉴 고르기 | 예산 · 카테고리 · 맛(복수) · 식사 상황 · 기분 → TOP3 추천, 추천 이유, 가성비·열량 |
| 메뉴 DB | 이름·맛·설명 검색, 카테고리 필터, 9개씩 페이지 나눔, 메뉴 카드 PNG 저장 |
| 꿀조합 | 메인 + 사이드 + 음료 조합, 상황별 보기 |
| **이용자 제안** | 메뉴 DB와 꿀조합에서 "제안하기"로 새 메뉴·조합 제안 → 관리자 승인 후 공개 |
| AI 말투 | 친절한 요리사 · 츤데레 셰프 · 발랄 마스코트 · 담백한 분석가 |
| 게시판 | 공지·안내 열람, 메뉴 제안 글 |
| 관리자 | 텍스트·메뉴·꿀조합·디자인 편집, 검수 → 승인 → 게시, 이용자 제안 승인·반려, 백업·복구 |

## 실행 방법 (처음 받은 분)

### 1. 준비물
- **Node.js 22.13 이상** (https://nodejs.org 에서 LTS 설치)
- 확인: 터미널에 `node -v` 입력 → `v22.13.0` 이상이면 됩니다.

### 2. 받기
```bash
git clone https://github.com/tolay1004/MenuPick.git
cd MenuPick
```
또는 GitHub 페이지에서 **Code → Download ZIP** 으로 받아 압축을 풀어도 됩니다.

### 3. 실행
**Windows** (PowerShell 또는 명령 프롬프트)
```powershell
npm start
```
또는 폴더의 `start.bat` 을 더블클릭해도 됩니다.

**macOS / Linux**
```bash
npm start
```

실행되면 다음 주소로 접속합니다.
- 사용자 사이트: http://localhost:3000/
- 관리자: http://localhost:3000/admin/ (아이디 `admin`)

### 4. 관리자 비밀번호 정하기 (선택, 권장)
처음 실행할 때 **임시 비밀번호가 터미널에 한 번 출력**됩니다. 그 값으로 로그인한 뒤 **사용자·권한** 메뉴에서 바꾸세요.
미리 정하고 싶다면 실행 전에 설정합니다.

```powershell
# Windows PowerShell
$env:ADMIN_PASSWORD = "8자-이상-비밀번호"; npm start
```
```bash
# macOS / Linux
ADMIN_PASSWORD="8자-이상-비밀번호" npm start
```

### 5. 설정 바꾸기 (선택)
`.env.example` 을 복사해 `.env` 를 만들면 포트, 세션 시간 등을 바꿀 수 있습니다. `.env` 는 비밀 정보가 들어갈 수 있으니 GitHub에 올리지 마세요.

| 이름 | 기본값 | 설명 |
|---|---|---|
| `PORT` | `3000` | 서버 포트 |
| `HOST` | `0.0.0.0` | 접속 허용 주소 (`127.0.0.1` 이면 이 PC에서만 접속) |
| `ADMIN_PASSWORD` | 임시 생성 | 최초 관리자 비밀번호 (처음 한 번만 사용) |
| `DATA_DIR` | `./data` | DB·업로드·백업 저장 위치 |
| `SESSION_HOURS` | `8` | 관리자 로그인 유지 시간 |

데이터는 `data/menupickai.db` (SQLite)에 저장됩니다. 이 폴더는 Git에 올라가지 않으며, 처음 실행하면 자동으로 만들어집니다.

## 이용자 제안 흐름
1. 사용자 사이트의 **메뉴 DB** 또는 **꿀조합**에서 "＋ 제안하기" 를 누르고 내용을 입력합니다.
2. 제안은 **승인 대기** 상태로 저장되며, 아직 사이트에는 보이지 않습니다.
3. 관리자가 **승인 관리 → 이용자 제안** 에서 승인하면 메뉴 DB 또는 꿀조합에 바로 공개됩니다. 반려하면 사유를 남길 수 있습니다.
4. 같은 IP는 1시간에 10건까지 제안할 수 있습니다.

## Vercel 정적 배포 (참고)
`vercel.json` 과 `api/` 폴더가 있어서 Vercel에 올리면 사이트를 볼 수 있습니다.
다만 Vercel에는 데이터 저장소가 없으므로 **관리자 편집과 이용자 제안 접수는 동작하지 않습니다.** 기능을 전부 쓰려면 위의 로컬 실행 방법을 사용하세요.

## 폴더 구조
```
MenuPick/
├─ server/                   백엔드 (Node.js, 외부 의존성 없음)
│  ├─ index.js               HTTP 서버 (정적 파일 + API)
│  ├─ routes.js              REST API (공개 / 인증 / 관리자)
│  ├─ cms.js                 콘텐츠 검수·게시·버전, 이용자 제안 승인
│  ├─ auth.js                로그인, 세션, 권한, CSRF, 로그인 잠금
│  ├─ db.js                  SQLite 스키마
│  ├─ recommend.js           추천 점수 엔진
│  ├─ backup.js              백업·복구
│  ├─ options.js             카테고리·맛·상황·기분 목록
│  └─ seed-data.js           처음 실행 때 넣는 기본 메뉴(70개)·꿀조합·말투
├─ public/                   사용자 사이트 (정적 파일)
├─ admin/                    관리자 화면 (정적 파일)
├─ api/ , vercel.json        Vercel 정적 배포용
├─ tests/                    API·제안·브라우저 점검 스크립트
└─ docs/                     관리자 가이드 등 (이전 버전 기준 문서)
```

## 테스트
서버를 테스트용 데이터 폴더로 띄운 뒤 실행합니다. 테스트는 데이터를 바꾸므로 운영 데이터가 없는 곳에서 실행하세요.

```powershell
# Windows PowerShell — 터미널 1: 테스트용 서버 (기본 포트 3000)
$env:DATA_DIR=".\data-test"; $env:ADMIN_PASSWORD="TestPass1234"; npm start
# 터미널 2
$env:ADMIN_PASSWORD="TestPass1234"; npm run test:submit
$env:BASE_URL="http://localhost:3000"; $env:ADMIN_PASSWORD="TestPass1234"; npm run test:api
```
```bash
# macOS / Linux — 터미널 1
DATA_DIR=./data-test ADMIN_PASSWORD=TestPass1234 npm start
# 터미널 2
ADMIN_PASSWORD=TestPass1234 npm run test:submit
BASE_URL=http://localhost:3000 ADMIN_PASSWORD=TestPass1234 npm run test:api
```

| 명령 | 점검 내용 |
|---|---|
| `npm run test:submit` | 이용자 제안 접수 → 관리자 승인 → 공개 반영, 반려 흐름 |
| `npm run test:api` | 추천, 보안, 게시 흐름, 버전 복원, 백업·복구 |
| `npm run test:e2e` | Edge 브라우저로 사용자·관리자 화면 점검 (Windows, Edge 설치 필요) |

## 라이선스
과제·내부 학습용입니다. 로고 이미지와 음식 데이터의 사용 권한은 소유자에게 확인하세요.

<img width="1516" height="655" alt="스크린샷 2026-12-20 122409" src="https://github.com/user-attachments/assets/1f8e17fd-f50c-4b88-9555-e26fcc89891f" />
