// menupickai API 회귀 점검 (외부 패키지 없음)
// 사용법: 서버 실행 후  ADMIN_PASSWORD=... node tests/api-smoke.mjs
// 주의: 콘텐츠와 사용자 데이터를 변경합니다. 운영 DB 가 아닌 테스트용 서버에서만 실행하세요.
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const PASSWORD = process.env.ADMIN_PASSWORD;
if (!PASSWORD) { console.error('ADMIN_PASSWORD 환경변수가 필요합니다.'); process.exit(1); }

let failed = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!cond) failed++; };

function jar() { let cookie = ''; return {
  set(res) { const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; },
  get header() { return cookie; },
}; }

async function call(method, path, { body, session, csrf } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session) headers.Cookie = session.header;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (session) session.set(res);
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, res };
}

const admin = jar();
const login = await call('POST', '/api/auth/login', { body: { username: 'admin', password: PASSWORD }, session: admin });
ok('관리자 로그인', login.status === 200);
const me = await call('GET', '/api/auth/me', { session: admin });
const csrf = me.data.csrf;

// 추천
const rec = await call('POST', '/api/recommend', { body: { budget: 'mid', taste: ['매운맛'], situation: '혼밥', mood: '든든하게', persona: 'p1' } });
ok('추천 TOP3 반환', rec.status === 200 && rec.data.top.length === 3);
ok('추천 이유 포함', rec.data.top.every((t) => t.reasons.length > 0));
const rec2 = await call('POST', '/api/recommend', { body: { budget: 'low', category: '디저트' } }); // 목록에 없는 카테고리 → 후보 0개 → 조건 완화
ok('후보 부족 시 조건 완화 안내', rec2.data.relaxed === true && rec2.data.top.length === 3);

// 보안
ok('비밀번호 오류 401', (await call('POST', '/api/auth/login', { body: { username: 'admin', password: 'wrong-pass' } })).status === 401);
ok('CSRF 없이 저장 403', (await call('PUT', '/api/admin/docs/theme', { body: { data: {} }, session: admin })).status === 403);
ok('비로그인 관리자 API 401', (await call('GET', '/api/admin/dashboard')).status === 401);
ok('관리자 경로 탈출 차단', (await fetch(`${BASE}/admin/..%2Fserver%2Findex.js`)).status !== 200);

// 콘텐츠 흐름: 임시저장 → 검수 → 게시 → 버전 복원
const site = await call('GET', '/api/admin/docs/site', { session: admin });
const original = site.data.draft.name;
const changed = { ...site.data.draft, name: 'SMOKE-TEST' };
await call('PUT', '/api/admin/docs/site', { body: { data: changed }, session: admin, csrf });
ok('임시저장은 공개 사이트 미반영', (await call('GET', '/api/site')).data.site.name === original);
await call('POST', '/api/admin/docs/site/publish', { session: admin, csrf });
ok('게시 후 공개 사이트 반영', (await call('GET', '/api/site')).data.site.name === 'SMOKE-TEST');
const versions = await call('GET', '/api/admin/docs/site/versions', { session: admin });
ok('게시 시 이전 버전 보관', versions.data.items.length >= 1);
await call('POST', `/api/admin/versions/${versions.data.items[0].id}/restore`, { session: admin, csrf });
await call('POST', '/api/admin/docs/site/publish', { session: admin, csrf });
ok('버전 복원 후 원래 이름 복구', (await call('GET', '/api/site')).data.site.name === original);

// 백업 · 복구
const bk = await call('POST', '/api/admin/backups', { session: admin, csrf });
ok('백업 생성', bk.status === 201);
await call('PUT', '/api/admin/docs/site', { body: { data: { ...changed, name: 'AFTER-BACKUP' } }, session: admin, csrf });
await call('POST', '/api/admin/docs/site/publish', { session: admin, csrf });
const rs = await call('POST', `/api/admin/backups/${bk.data.name}/restore`, { body: { confirm: 'RESTORE' }, session: admin, csrf });
ok('백업 복구 성공', rs.status === 200);
ok('복구 후 백업 시점 값', (await call('GET', '/api/site')).data.site.name === original);
const users = await call('GET', '/api/admin/users', { session: admin });
ok('복구 후 사용자 계정 유지', users.status === 200 && users.data.items.length >= 1);
await call('DELETE', `/api/admin/backups/${encodeURIComponent(bk.data.name)}`, { session: admin, csrf }).catch(() => {});

// 메뉴 제안 (공개 입력 → 승인 대기)
const sg = await call('POST', '/api/suggestions', { body: { name: 'SMOKE메뉴', reason: 'test' } });
ok('메뉴 제안 접수', sg.status === 201);
const pend = await call('GET', '/api/admin/posts?status=pending', { session: admin });
ok('제안이 승인 대기에 등록', pend.data.items.some((p) => p.title.includes('SMOKE메뉴')));

console.log(`\n결과: ${failed === 0 ? '전체 통과' : failed + '건 실패'}`);
process.exit(failed ? 1 : 0);
