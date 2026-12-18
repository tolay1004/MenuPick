// 이용자 제안 흐름 점검: 제안 접수 → 관리자 목록 → 승인(공개 반영) / 반려
// 실행: 서버를 테스트 DB로 띄운 뒤 `npm run test:submit`
const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`;
const PASS = process.env.ADMIN_PASSWORD;
if (!PASS) { console.error('ADMIN_PASSWORD 환경 변수가 필요합니다.'); process.exit(1); }

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) failed++; };

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, {
    method: opts.method || 'GET',
    headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.cookie ? { Cookie: opts.cookie } : {}), ...(opts.csrf ? { 'X-CSRF-Token': opts.csrf } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
}

const menu = {
  name: '점검용 테스트 메뉴', category: '분식', emoji: '🍡', price: 6500, kcal: 510, satiety: 4,
  tastes: ['매운맛'], situations: ['야식'], moods: ['기분전환'], desc: '테스트 제안입니다.',
};
const combo = { title: '점검용 테스트 조합', main: '떡볶이', side: '김밥', drink: '사이다', emoji: '🍢', situations: ['야식'], reason: '테스트' };

(async () => {
  console.log('[1] 제안 접수 검증');
  const bad = await call('/api/submissions', { method: 'POST', body: { kind: 'menu', payload: { name: '' } } });
  ok(bad.status === 400, `이름 없는 메뉴 제안은 거부 (${bad.status})`);
  const badKind = await call('/api/submissions', { method: 'POST', body: { kind: 'x', payload: {} } });
  ok(badKind.status === 400, `잘못된 종류는 거부 (${badKind.status})`);
  const m = await call('/api/submissions', { method: 'POST', body: { kind: 'menu', nickname: '테스트', payload: menu } });
  ok(m.status === 201 && m.data.id, `메뉴 제안 접수 (id ${m.data.id})`);
  const c = await call('/api/submissions', { method: 'POST', body: { kind: 'combo', nickname: '테스트', payload: combo } });
  ok(c.status === 201 && c.data.id, `꿀조합 제안 접수 (id ${c.data.id})`);

  console.log('[2] 공개 전에는 보이지 않음');
  let site = (await call('/api/site')).data;
  ok(!site.foods.some((f) => f.name === menu.name), '승인 전 메뉴 DB에 없음');

  console.log('[3] 관리자 로그인 후 승인');
  const login = await call('/api/auth/login', { method: 'POST', body: { username: 'admin', password: PASS } });
  ok(login.status === 200, '관리자 로그인');
  const cookie = (login.setCookie || '').split(';')[0];
  const csrf = login.data.csrf;
  const list = await call('/api/admin/submissions?status=pending', { cookie });
  ok(list.data.items && list.data.items.some((x) => x.id === m.data.id), '관리자 목록에 메뉴 제안 표시');
  const ap = await call(`/api/admin/submissions/${m.data.id}/approve`, { method: 'POST', cookie, csrf });
  ok(ap.status === 200, `메뉴 제안 승인 (${ap.status})`);
  const ap2 = await call(`/api/admin/submissions/${c.data.id}/approve`, { method: 'POST', cookie, csrf });
  ok(ap2.status === 200, `꿀조합 제안 승인 (${ap2.status})`);
  const again = await call(`/api/admin/submissions/${m.data.id}/approve`, { method: 'POST', cookie, csrf });
  ok(again.status === 400, `이미 처리된 제안 재승인은 거부 (${again.status})`);

  console.log('[4] 승인 후 공개 반영');
  site = (await call('/api/site')).data;
  ok(site.foods.some((f) => f.name === menu.name), '메뉴 DB에 승인된 메뉴 공개');
  ok(site.combos.some((x) => x.title === combo.title), '꿀조합에 승인된 조합 공개');

  console.log('[5] 반려 흐름');
  const r = await call('/api/submissions', { method: 'POST', body: { kind: 'menu', nickname: '테스트', payload: { ...menu, name: '반려될 메뉴' } } });
  const rj = await call(`/api/admin/submissions/${r.data.id}/reject`, { method: 'POST', cookie, csrf, body: { reason: '테스트 반려' } });
  ok(rj.status === 200, '제안 반려');
  site = (await call('/api/site')).data;
  ok(!site.foods.some((f) => f.name === '반려될 메뉴'), '반려된 메뉴는 공개되지 않음');

  console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
