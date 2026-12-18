# 데이터베이스 구성

- 엔진: **SQLite** (Node.js 내장 `node:sqlite`), 파일: `data/menupickai.db`
- 설정: WAL 모드, 외래키 ON, busy_timeout 5초
- 스키마는 `server/db.js` 에 `CREATE TABLE IF NOT EXISTS` 로 정의되어 있어 처음 실행하면 자동 생성됩니다.

## 테이블 요약

| 테이블 | 역할 | 주요 컬럼 |
|---|---|---|
| `users` | 관리자 계정 | id, username(유일), display_name, password_hash(scrypt), role(admin/editor/viewer), active, created_at |
| `sessions` | 로그인 세션 | token_hash(SHA-256), user_id, csrf, expires_at |
| `cms_docs` | 콘텐츠 문서 7종 | doc_key(PK), draft(JSON), published(JSON), status(draft/pending/published), updated_at, updated_by, published_at, published_by |
| `versions` | 버전 이력 | id, doc_key, snapshot(JSON, 이전 게시본), note, created_by, created_at |
| `posts` | 게시판 글·메뉴 제안 | id, title, body, category, image, status, pinned, author, author_id, created_at, updated_at, published_at, approved_by |
| `uploads` | 업로드 이미지 메타데이터 | id, original_name, stored_name(무작위), mime, size, uploaded_by, created_at |
| `audit_log` | 작업 이력 | id, user_id, username, action, target, detail, created_at |
| `rate_limits` | 로그인 실패·제안 횟수 제한 | bucket(PK), count, reset_at |

### `cms_docs.doc_key` 값

| doc_key | 내용 (JSON) |
|---|---|
| `theme` | 색상(7종), 글꼴(family, baseSize), 모서리(radius), 그림자(shadow) |
| `site` | 사이트 이름·슬로건·로고 경로·푸터·문의 |
| `nav` | 상단 메뉴 배열 `[{id,label,target,visible}]` |
| `sections` | 홈페이지 섹션 배열 `[{id,type,label,visible,title,subtitle,text,buttonText,buttonLink,image}]` |
| `foods` | 메뉴 배열 (이름, 분류, 가격, 열량, 포만감, 태그 3종, 설명, 사진, 표시 여부) |
| `combos` | 꿀조합 배열 (제목, 메인, 사이드, 음료, 상황, 이유) |
| `personas` | AI 말투 배열 (이름, 이모지, 오프닝, 클로징) |

## 게시 흐름과 데이터

```
편집(저장) ──▶ cms_docs.draft 갱신, status = draft
검수 요청  ──▶ status = pending
승인·게시  ──▶ ① 기존 published 를 versions 에 복사 보관
              ② published = draft, status = published
              ③ audit_log 기록
반려       ──▶ status = draft
버전 복원  ──▶ 선택 버전을 draft 로 복사, status = draft (게시 전까지 공개 사이트 불변)
```

공개 사이트 API(`/api/site`)는 `cms_docs.published` 만 읽습니다. 미리보기(`?preview=1`, 관리자 로그인 필요)만 `draft` 를 읽습니다.

## 백업 · 복구 구조
- 백업 파일: `data/backups/backup-<시각>.db` (SQLite `VACUUM INTO` 로 생성한 완전한 사본)
- 이미지 폴더 사본: `data/backups/backup-<시각>.db_uploads/`
- 복구 시 `ATTACH` 로 백업 파일을 열고 `cms_docs`, `versions`, `posts`를 교체합니다. (`uploads` 메타데이터는 복구 대상이 아니며, 이미지 파일은 `_uploads` 폴더에서 빠진 것만 복사됩니다)
- 사용자(`users`)·세션(`sessions`)은 복구되지 않습니다.

## 직접 조회 (선택)
SQLite 클라이언트(예: DB Browser for SQLite)로 `data/menupickai.db` 를 열면 확인할 수 있습니다.
**서버가 실행 중일 때 직접 수정하지 마세요.** 수정은 관리자 화면을 이용하세요.

```sql
SELECT doc_key, status, updated_at FROM cms_docs;
SELECT username, action, target, created_at FROM audit_log ORDER BY id DESC LIMIT 20;
```

## 운영 시 권장
- 정기적으로 관리자 화면에서 백업을 만들고, `data/backups/` 를 외부 저장소에 복사하세요.
- 대규모 확장(동시 편집자 다수, 수만 건 이상)이 필요하면 PostgreSQL 등으로 옮기는 것을 권장합니다. 현재 구조는 `server/cms.js`, `server/routes.js` 의 DB 호출부만 교체하면 됩니다.
