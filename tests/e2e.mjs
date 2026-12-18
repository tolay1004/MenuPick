// menupickai 브라우저 E2E 점검 스크립트 (외부 패키지 없음, Node 22+ 내장 fetch/WebSocket 사용)
// 사용법: 서버를 먼저 실행한 뒤  node tests/e2e.mjs
//   환경변수 ADMIN_PASSWORD 에 관리자 비밀번호를 지정해야 합니다.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const PASSWORD = process.env.ADMIN_PASSWORD;
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;

if (!PASSWORD) { console.error('ADMIN_PASSWORD 환경변수가 필요합니다.'); process.exit(1); }

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'mpk-e2e-'))}`, '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' });

async function waitJson(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { return await (await fetch(url)).json(); } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  throw new Error('DevTools 연결 실패');
}

class Page {
  constructor(wsUrl) {
    this.id = 0; this.pending = new Map(); this.errors = [];
    this.ws = new WebSocket(wsUrl);
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { this.pending.get(msg.id)(msg); this.pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; this.errors.push(`${d.exception?.description || d.text} @ ${d.url || ''}:${d.lineNumber}:${d.columnNumber}`); }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') this.errors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res) => { this.pending.set(id, res); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
    return r.result.result.value;
  }
  async waitFor(expr, timeout = 8000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try { if (await this.eval(expr)) return true; } catch { /* 재시도 */ }
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  }
  async navigate(url) { await this.send('Page.navigate', { url }); await new Promise((r) => setTimeout(r, 600)); }
  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  }
  async shot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const fs = await import('node:fs');
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  }
}

try {
  const targets = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page0 = targets.find((t) => t.type === 'page');
  const page = new Page(page0.webSocketDebuggerUrl);
  await page.ready;
  await page.send('Page.enable'); await page.send('Runtime.enable');
  const shotsDir = path.resolve('data/e2e');
  const fs = await import('node:fs'); fs.mkdirSync(shotsDir, { recursive: true });

  // 1) 사용자 사이트 - 데스크톱 / 모바일
  await page.setViewport(1280, 900);
  await page.navigate(`${BASE}/`);
  check('사이트 섹션 렌더링', await page.waitFor(`document.querySelectorAll('#app section.sec, #app section.hero').length >= 6`));
  await page.eval(`document.getElementById('btn-recommend') && document.getElementById('btn-recommend').click()`);
  check('TOP3 추천 결과 표시', await page.waitFor(`document.querySelectorAll('.rank-card').length === 3`));
  await page.eval(`document.querySelector('.chip[data-group="taste"][data-value="매운맛"]').click()`);
  check('맛 칩 토글', await page.eval(`document.querySelector('.chip[data-group="taste"][data-value="매운맛"]').getAttribute('aria-pressed') === 'true'`));
  await page.eval(`document.querySelector('[data-open-card]').click()`);
  check('카드 모달 열림 + 캔버스', await page.waitFor(`document.getElementById('modal').open && document.getElementById('modal-canvas')`));
  await page.eval(`document.querySelector('[data-close]').click()`);
  await page.eval(`document.getElementById('food-q') && (document.getElementById('food-q').value='김', document.getElementById('food-q').dispatchEvent(new Event('input', { bubbles: true })))`);
  check('메뉴 검색 필터', await page.waitFor(`document.querySelectorAll('#food-grid .food-card').length >= 1 && document.querySelectorAll('#food-grid .food-card').length < 26`));
  await page.setViewport(390, 844, true);
  await page.navigate(`${BASE}/`);
  await page.waitFor(`document.querySelectorAll('.sec').length >= 6`);
  check('모바일 햄버거 버튼 표시', await page.eval(`getComputedStyle(document.getElementById('menu-toggle')).display !== 'none'`));
  await page.shot(path.join(shotsDir, 'user-mobile.png'));
  await page.setViewport(1280, 900);

  // 2) 관리자 로그인
  await page.navigate(`${BASE}/admin/`);
  check('관리자 로그인 화면', await page.waitFor(`!document.getElementById('login-view').hidden`));
  await page.eval(`(() => { document.getElementById('li-user').value='admin'; document.getElementById('li-pass').value=${JSON.stringify(PASSWORD)}; document.querySelector('[data-form="login"] button[type=submit]').click(); })()`);
  check('관리자 대시보드 진입', await page.waitFor(`!document.getElementById('app-view').hidden && document.querySelector('.stats')`));
  await page.shot(path.join(shotsDir, 'admin-dashboard.png'));

  // 3) 각 화면 이동
  const pages = [
    ['sections', '.doc-bar'], ['nav', 'table'], ['theme', '#theme-form'], ['site', '[data-form="site"]'],
    ['foods', '#food-body'], ['combos', 'table'], ['personas', '.grid2'], ['posts', 'table'], ['media', '.media-grid, .card'],
    ['approvals', 'table'], ['history', 'table'], ['users', 'table'], ['backup', 'table'],
  ];
  for (const [id, sel] of pages) {
    await page.eval(`location.hash = '#${id}'`);
    const ok = await page.waitFor(`document.getElementById('page-title').textContent.length > 0 && !!document.querySelector('#main ${sel.split(',')[0].trim() === sel ? sel : sel}')`, 6000);
    check(`관리자 화면: ${id}`, ok);
  }

  // 4) 메뉴 DB 에 새 메뉴 추가 (대화상자)
  await page.eval(`location.hash = '#foods'`);
  await page.waitFor(`!!document.querySelector('[data-act="food-add"]')`);
  await page.eval(`document.querySelector('[data-act="food-add"]').click()`);
  await page.waitFor(`document.getElementById('dlg').open`);
  await page.eval(`(() => { const f = document.querySelector('#dlg-box'); f.querySelector('[name=name]').value='E2E테스트메뉴'; f.querySelector('[name=price]').value='7000'; f.querySelector('[name=kcal]').value='400'; })()`);
  await page.eval(`document.querySelector('#dlg-box button[type=submit]').click()`);
  check('메뉴 추가 후 목록 반영', await page.waitFor(`document.getElementById('food-body') && document.getElementById('food-body').textContent.includes('E2E테스트메뉴')`));
  await page.shot(path.join(shotsDir, 'admin-foods.png'));

  // 5) 공개 사이트에는 아직 미반영 (임시저장) → 승인 전 확인
  const siteBefore = await (await fetch(`${BASE}/api/site`)).json();
  check('임시저장은 공개 사이트에 미반영', !siteBefore.foods.some((f) => f.name === 'E2E테스트메뉴'));

  // 6) 공개 사이트 최종 점검 (에러 없는지)
  check('브라우저 콘솔/스크립트 오류 없음', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('E2E 실행', false, e.message);
} finally {
  edge.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n결과: ${results.length - failed}/${results.length} 통과`);
  process.exit(failed ? 1 : 0);
}

