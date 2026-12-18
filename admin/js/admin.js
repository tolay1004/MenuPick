/* menupickai 관리자 스크립트
 * 임시저장(자동) → 검수 요청 → 관리자 승인(게시) 흐름, 버전 복원, 백업/복구, 권한별 메뉴 노출
 */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
  const won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';
  const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const S = { me: null, roles: {}, csrf: '', docs: {}, opts: {}, pending: 0, route: 'dashboard', personas: [] };
  const CORE_SECTIONS = ['hero', 'picker', 'foods', 'combos', 'cards', 'persona', 'board'];
  const FONTS = ['Jua', 'Gamja Flower', 'Cute Font', 'Gaegu', 'Black Han Sans', 'Noto Sans KR', 'Nanum Gothic'];
  const PERM_LABEL = { read: '열람', edit: '임시저장·업로드·글 작성', request: '검수 요청', publish: '승인·게시·버전 복원', users: '사용자·권한 관리', backup: '백업·복구', audit: '변경 이력 열람' };
  const ACT = {
    'auth.login': '로그인', 'auth.logout': '로그아웃', 'draft.save': '임시저장', 'doc.request': '검수 요청', 'doc.publish': '게시(승인)',
    'doc.reject': '반려', 'version.restore': '버전 복원', 'post.create': '글 작성', 'post.update': '글 수정', 'post.request': '글 검수 요청',
    'post.publish': '글 게시', 'post.reject': '글 반려', 'post.delete': '글 삭제', 'upload.create': '이미지 업로드', 'upload.delete': '이미지 삭제',
    'user.create': '사용자 추가', 'user.update': '사용자 수정', 'backup.create': '백업 생성', 'backup.restore': '백업 복구',
    'backup.delete': '백업 삭제', 'backup.export': '내용 내보내기', 'post.create_x': '',
  };
  const DOC_LABEL = { theme: '디자인', site: '사이트 정보', nav: '상단 메뉴', sections: '홈페이지 섹션', foods: '메뉴 DB', combos: '꿀조합', personas: 'AI 말투' };

  const can = (perm) => !!S.me && (S.roles[S.me.role] || []).includes(perm);

  /* ---------- 공통 ---------- */
  function toast(msg, isErr = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = 'toast'; }, 2800);
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-CSRF-Token'] = S.csrf;
    const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/api/auth/login') {
      showLogin('세션이 만료되었어요. 다시 로그인해 주세요.');
      throw new Error('로그인이 필요합니다.');
    }
    if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
    return data;
  }

  async function loadDoc(key, force = false) {
    if (force || !S.docs[key]) S.docs[key] = await api(`/api/admin/docs/${key}`);
    return S.docs[key];
  }

  /** 자동 임시저장: 변경 즉시 서버 draft 에 저장 */
  async function commit(key, data, msg = '자동 임시저장되었어요') {
    S.docs[key] = await api(`/api/admin/docs/${key}`, { method: 'PUT', body: { data } });
    toast(msg);
    return S.docs[key];
  }

  function statusPill(s) {
    return { published: '<span class="pill pill-published">게시됨</span>', draft: '<span class="pill pill-draft">임시저장 (미게시)</span>', pending: '<span class="pill pill-pending">승인 대기</span>' }[s] || '';
  }

  function docBar(key, doc) {
    const hint = doc.status === 'draft'
      ? '변경 내용은 자동 임시저장됩니다. 검수 요청하거나 관리자가 게시해야 홈페이지에 반영돼요.'
      : doc.status === 'pending' ? '관리자의 승인을 기다리는 중입니다. 승인 전까지 홈페이지에는 이전 내용이 보입니다.'
        : '현재 홈페이지에 게시된 상태입니다.';
    return `
      <div class="doc-bar">
        <div class="grow">${statusPill(doc.status)} <span class="muted small">마지막 수정 ${fmt(doc.updatedAt)}</span>
          <div class="small muted">${hint}</div></div>
        <a class="btn" href="/?preview=1" target="_blank" rel="noopener">👀 미리보기</a>
        ${can('request') && doc.status === 'draft' ? `<button class="btn" data-act="doc-request" data-key="${key}">검수 요청</button>` : ''}
        ${can('publish') && doc.status !== 'published' ? `<button class="btn btn-ok" data-act="doc-publish" data-key="${key}">✔ 게시(승인)</button>` : ''}
        ${can('publish') && doc.status === 'pending' ? `<button class="btn btn-danger" data-act="doc-reject" data-key="${key}">반려</button>` : ''}
      </div>`;
  }

  /* ---------- 대화상자 ---------- */
  function openDialog(title, bodyHtml, onSubmit, submitText = '저장') {
    const dlg = $('#dlg');
    const box = $('#dlg-box');
    box.innerHTML = `<h2>${esc(title)}</h2>${bodyHtml}
      <div class="dlg-actions">
        <button type="button" class="btn" data-close-dlg>취소</button>
        <button type="submit" class="btn btn-primary">${esc(submitText)}</button>
      </div>`;
    box.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await onSubmit(readForm(box));
        dlg.close();
      } catch (err) { toast(err.message, true); }
    };
    dlg.showModal();
    const first = box.querySelector('input,select,textarea');
    if (first) first.focus();
  }

  function readForm(root) {
    const out = {};
    root.querySelectorAll('[name]').forEach((el) => {
      const n = el.name;
      if (el.type === 'checkbox') {
        if (el.dataset.multi !== undefined) { out[n] = out[n] || []; if (el.checked) out[n].push(el.value); }
        else out[n] = el.checked;
      } else if (el.type === 'radio') { if (el.checked) out[n] = el.value; }
      else if (el.type === 'number' || el.type === 'range') out[n] = Number(el.value);
      else out[n] = el.value;
    });
    return out;
  }

  function field(label, inner, help = '') {
    return `<div class="field"><label>${esc(label)}</label>${inner}${help ? `<span class="help">${esc(help)}</span>` : ''}</div>`;
  }
  const txt = (name, value = '', req = false) => `<input class="input" name="${name}" value="${esc(value)}" ${req ? 'required' : ''} />`;
  const area = (name, value = '') => `<textarea class="textarea" name="${name}">${esc(value)}</textarea>`;
  const sel = (name, options, value) => `<select class="select" name="${name}">${options.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`;
  }).join('')}</select>`;
  const multi = (name, options, values = []) => `<div class="chk-group">${options.map((o) => `
    <label class="check"><input type="checkbox" name="${name}" value="${esc(o)}" data-multi ${values.includes(o) ? 'checked' : ''} />${esc(o)}</label>`).join('')}</div>`;
  const imageField = (name, value = '', label = '이미지') => `
    <div class="field"><label>${esc(label)}</label>
      <div class="row">
        <img id="img-prev-${name}" src="${esc(value)}" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:12px;border:1px solid #EADFD0;${value ? '' : 'display:none'}" />
        <input type="hidden" name="${name}" value="${esc(value)}" />
        <button type="button" class="btn" data-act="pick-image" data-target="${name}">🖼 이미지 선택/업로드</button>
        <button type="button" class="btn btn-ghost" data-act="clear-image" data-target="${name}">제거</button>
      </div></div>`;

  /* ---------- 미디어 선택 (두 번째 대화상자) ---------- */
  function openMediaPicker(onPick) {
    let dlg = $('#dlg2');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'dlg2'; dlg.className = 'dlg';
      dlg.innerHTML = '<div class="dlg-box" id="dlg2-box"></div>';
      document.body.appendChild(dlg);
    }
    const box = $('#dlg2-box');
    box.innerHTML = `<h2>이미지 선택</h2>
      <div class="row" style="margin-bottom:12px"><input type="file" id="mp-file" accept="image/png,image/jpeg,image/gif,image/webp" class="input" style="max-width:320px" />
      <span class="muted small">PNG·JPG·GIF·WEBP, 3MB 이하</span></div>
      <div id="mp-list" class="picker-list"><div class="empty">불러오는 중…</div></div>
      <div class="dlg-actions"><button class="btn" data-close-dlg2>닫기</button></div>`;
    const loadList = async () => {
      const d = await api('/api/admin/uploads');
      $('#mp-list').innerHTML = d.items.map((u) => `<button type="button" data-pick="${esc(u.url)}" title="${esc(u.name)}"><img src="${esc(u.url)}" alt="${esc(u.name)}" /><span>${esc(u.name)}</span></button>`).join('')
        || '<div class="empty">업로드된 이미지가 없어요.</div>';
    };
    box.onclick = async (e) => {
      if (e.target.closest('[data-close-dlg2]')) return dlg.close();
      const p = e.target.closest('[data-pick]');
      if (p) { onPick(p.dataset.pick); dlg.close(); }
    };
    $('#mp-file').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) return toast('이미지는 3MB 이하만 가능해요.', true);
      const dataUrl = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
      try {
        const up = await api('/api/admin/uploads', { method: 'POST', body: { name: file.name, dataUrl } });
        toast('이미지를 업로드했어요.');
        onPick(up.url); dlg.close();
      } catch (err) { toast(err.message, true); }
    };
    dlg.showModal();
    loadList().catch((err) => toast(err.message, true));
  }

  /* ---------- 라우팅 ---------- */
  const ROUTES = [
    { id: 'dashboard', title: '대시보드', group: '시작', icon: '🏠', render: renderDashboard },
    { id: 'sections', title: '홈페이지 섹션', group: '홈페이지 편집', icon: '🧩', render: renderSections },
    { id: 'nav', title: '상단 메뉴', group: '홈페이지 편집', icon: '🧭', render: renderNav },
    { id: 'theme', title: '디자인 (색상·글꼴)', group: '홈페이지 편집', icon: '🎨', render: renderTheme },
    { id: 'site', title: '사이트 정보·로고', group: '홈페이지 편집', icon: 'ℹ️', render: renderSite },
    { id: 'foods', title: '메뉴 데이터베이스', group: '콘텐츠', icon: '🍽️', render: renderFoods },
    { id: 'combos', title: '꿀조합', group: '콘텐츠', icon: '🍯', render: renderCombos },
    { id: 'personas', title: 'AI 말투', group: '콘텐츠', icon: '💬', render: renderPersonas },
    { id: 'posts', title: '게시판', group: '콘텐츠', icon: '📋', render: renderPosts },
    { id: 'media', title: '이미지 라이브러리', group: '콘텐츠', icon: '🖼️', render: renderMedia },
    { id: 'approvals', title: '승인 관리', group: '게시 관리', icon: '✅', render: renderApprovals },
    { id: 'history', title: '변경 이력·버전 복원', group: '게시 관리', icon: '🕘', render: renderHistory },
    { id: 'users', title: '사용자·권한', group: '시스템', icon: '👥', perm: 'users', render: renderUsers },
    { id: 'backup', title: '백업·복구', group: '시스템', icon: '💾', perm: 'backup', render: renderBackup },
  ];

  function buildSideNav() {
    let group = '';
    let html = '';
    ROUTES.forEach((r) => {
      if (r.perm && !can(r.perm)) return;
      if (r.group !== group) { group = r.group; html += `<div class="nav-group">${esc(group)}</div>`; }
      const badge = r.id === 'approvals' && S.pending ? `<span class="badge-count">${S.pending}</span>` : '';
      html += `<a class="nav-item" href="#${r.id}" data-route="${r.id}">${r.icon} ${esc(r.title)} ${badge}</a>`;
    });
    $('#side-nav').innerHTML = html;
    markRoute();
  }

  function markRoute() {
    document.querySelectorAll('#side-nav .nav-item').forEach((a) => {
      if (a.dataset.route === S.route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  async function go() {
    if (!S.me) return;
    const id = (location.hash || '#dashboard').slice(1);
    const r = ROUTES.find((x) => x.id === id) || ROUTES[0];
    if (r.perm && !can(r.perm)) { toast('이 메뉴에 접근할 권한이 없어요.', true); location.hash = '#dashboard'; return; }
    S.route = r.id;
    $('#page-title').textContent = r.title;
    markRoute();
    $('#sidebar').classList.remove('open');
    $('#main').innerHTML = '<div class="empty">불러오는 중…</div>';
    try { await r.render(); }
    catch (e) { if (!/로그인/.test(e.message)) $('#main').innerHTML = `<div class="card">불러오지 못했어요: ${esc(e.message)}</div>`; }
    $('#main').focus();
  }

  async function refreshPending() {
    try {
      const d = await api('/api/admin/dashboard');
      S.pending = d.pendingDocs.length + d.pendingPosts;
      buildSideNav();
    } catch { /* 무시 */ }
  }

  /* ========================= 페이지 ========================= */

  async function renderDashboard() {
    const d = await api('/api/admin/dashboard');
    S.pending = d.pendingDocs.length + d.pendingPosts;
    buildSideNav();
    const max = Math.max(1, ...Object.values(d.categoryCounts));
    const bars = Object.entries(d.categoryCounts).map(([k, v]) => `
      <div class="bar-row"><span>${esc(k)}</span><div class="track"><div class="fill" style="width:${Math.round(v / max * 100)}%"></div></div><b>${v}</b></div>`).join('');
    const logs = d.recentActivity.map((a) => `<tr><td>${fmt(a.created_at)}</td><td>${esc(a.username)}</td><td>${esc(ACT[a.action] || a.action)}</td><td>${esc(a.target)}</td></tr>`).join('');
    const pendingText = S.pending ? `승인 대기 ${S.pending}건이 있어요.` : '승인 대기 항목이 없어요.';
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>안녕하세요, ${esc(S.me.displayName || S.me.username)}님 👋</h2>
        <p>${esc(pendingText)} 숫자 카드를 누르면 해당 메뉴로 이동해요.</p></div></div>
      <div class="stats">
        <a class="stat ${S.pending ? 'warn' : ''}" href="#approvals"><div class="num">${S.pending}</div><div class="lbl">승인 대기 항목</div></a>
        <a class="stat" href="#foods"><div class="num">${d.foodCount}</div><div class="lbl">등록된 메뉴</div></a>
        <a class="stat" href="#posts"><div class="num">${d.publishedPosts}</div><div class="lbl">게시된 글</div></a>
        <a class="stat" href="#media"><div class="num">${d.uploadCount}</div><div class="lbl">업로드 이미지</div></a>
      </div>
      <div class="grid2">
        <div class="card"><div class="card-head"><h3>📊 카테고리별 메뉴 수</h3></div><div class="bars">${bars}</div></div>
        <div class="card"><div class="card-head"><h3>🕘 최근 활동</h3><a href="#history">전체 보기</a></div>
          <div class="table-wrap"><table><thead><tr><th>시간</th><th>사용자</th><th>작업</th><th>대상</th></tr></thead>
          <tbody>${logs || '<tr><td colspan="4" class="empty">활동 기록이 없어요.</td></tr>'}</tbody></table></div></div>
      </div>
      <div class="grid2">
        <div class="card"><h3>💾 백업 상태</h3>
          <p>${d.lastBackup ? `최근 백업: <b>${fmt(d.lastBackup.createdAt)}</b> (${Math.round(d.lastBackup.size / 1024)} KB)` : '<span style="color:#D64545">아직 백업이 없어요. 백업·복구 메뉴에서 백업을 만들어 두세요.</span>'}</p>
          ${can('backup') ? '<a class="btn" href="#backup">백업 관리로 이동</a>' : ''}</div>
        <div class="card"><h3>🚀 빠른 작업</h3>
          <div class="row">
            <a class="btn" href="#sections">🧩 섹션 편집</a><a class="btn" href="#foods">🍽️ 메뉴 추가</a>
            <a class="btn" href="#posts">📋 공지 작성</a><a class="btn" href="/?preview=1" target="_blank" rel="noopener">👀 미리보기</a>
          </div>
          <p class="muted small" style="margin-top:12px">사용 설명서: 프로젝트의 docs/ADMIN_GUIDE.md 를 참고하세요.</p></div>
      </div>`;
  }

  /* ----- 섹션 ----- */
  function sectionFormFields(s) {
    const t = s.type;
    const withTitle = ['hero', 'banner', 'text', 'picker', 'foods', 'combos', 'cards', 'persona', 'board'].includes(t);
    let f = field('관리용 이름', txt('label', s.label || t, true), '목록에서만 보이는 이름입니다.');
    if (withTitle) f += field('제목', txt('title', s.title || ''));
    if (t !== 'text') f += field('부제목 / 설명', area('subtitle', s.subtitle || ''));
    if (t === 'text') f += field('본문', area('text', s.text || ''), '줄바꿈이 그대로 표시됩니다.');
    if (t === 'hero' || t === 'banner') {
      f += field('버튼 글자', txt('buttonText', s.buttonText || ''));
      f += field('버튼 링크', txt('buttonLink', s.buttonLink || ''), '예: #picker, #combos, https://…');
      f += imageField('image', s.image || '', t === 'hero' ? '메인 이미지 (선택, 없으면 캐릭터 일러스트)' : '배너 이미지 (선택)');
    }
    return f;
  }

  async function renderSections() {
    const doc = await loadDoc('sections');
    const rows = doc.draft.map((s, i) => `
      <tr>
        <td><div class="reorder"><button data-act="move" data-key="sections" data-idx="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button>
          <button data-act="move" data-key="sections" data-idx="${i}" data-dir="1" ${i === doc.draft.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></div></td>
        <td><label class="switch"><input type="checkbox" data-change="toggle" data-key="sections" data-idx="${i}" ${s.visible ? 'checked' : ''} /><span></span></label></td>
        <td><b>${esc(s.label || s.type)}</b><div class="muted small">종류: ${esc(s.type)} · ID: ${esc(s.id)}</div></td>
        <td>${esc(s.title || s.text || '')}</td>
        <td class="row"><button class="btn btn-sm" data-act="section-edit" data-idx="${i}">편집</button>
          ${CORE_SECTIONS.includes(s.id) ? '' : `<button class="btn btn-sm btn-danger" data-act="section-del" data-idx="${i}">삭제</button>`}</td>
      </tr>`).join('');
    $('#main').innerHTML = `
      ${docBar('sections', doc)}
      <div class="help-box">📌 <b>섹션</b>은 홈페이지에 위에서 아래 순서로 나타나는 블록입니다. 스위치를 끄면 홈페이지에서 숨겨지고, ▲▼로 순서를 바꿀 수 있어요. 메뉴 상단 링크는 섹션 ID 와 연결됩니다.</div>
      <div class="card">
        <div class="card-head"><h3>섹션 목록</h3><div class="row"><button class="btn btn-primary" data-act="section-add">+ 텍스트/배너 섹션 추가</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>순서</th><th>표시</th><th>섹션</th><th>내용 미리보기</th><th>관리</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      </div>`;
  }

  function sectionEditor(s, onSave) {
    openDialog(`섹션 편집 · ${s.label || s.type}`, `<form class="modal-form">${sectionFormFields(s)}</form>`, async (v) => {
      const doc = await loadDoc('sections');
      const list = doc.draft.map((x) => (x.id === s.id ? { ...x, ...v, image: v.image !== undefined ? v.image : x.image } : x));
      await commit('sections', list);
      if (onSave) onSave();
      renderSections();
    });
  }

  /* ----- 상단 메뉴 ----- */
  async function renderNav() {
    const doc = await loadDoc('nav');
    const sections = (await loadDoc('sections')).draft;
    const targets = sections.map((s) => [s.id, `${s.label || s.type} (#${s.id})`]);
    const rows = doc.draft.map((n, i) => `
      <tr>
        <td><div class="reorder"><button data-act="move" data-key="nav" data-idx="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button data-act="move" data-key="nav" data-idx="${i}" data-dir="1" ${i === doc.draft.length - 1 ? 'disabled' : ''}>▼</button></div></td>
        <td><input class="input" value="${esc(n.label)}" data-change="nav-field" data-field="label" data-idx="${i}" maxlength="40" aria-label="메뉴 이름" /></td>
        <td>${sel('t', targets, n.target).replace('<select', `<select data-change="nav-field" data-field="target" data-idx="${i}"`)}</td>
        <td><label class="switch"><input type="checkbox" data-change="toggle" data-key="nav" data-idx="${i}" ${n.visible ? 'checked' : ''} /><span></span></label></td>
        <td><button class="btn btn-sm btn-danger" data-act="nav-del" data-idx="${i}">삭제</button></td>
      </tr>`).join('');
    $('#main').innerHTML = `
      ${docBar('nav', doc)}
      <div class="help-box">🧭 상단 메뉴의 이름과 이동 대상을 정합니다. 대상은 <b>홈페이지 섹션</b>에서 만든 섹션 중 하나입니다.</div>
      <div class="card">
        <div class="card-head"><h3>메뉴 목록</h3><button class="btn btn-primary" data-act="nav-add">+ 메뉴 추가</button></div>
        <div class="table-wrap"><table><thead><tr><th>순서</th><th>메뉴 이름</th><th>이동 섹션</th><th>표시</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      </div>`;
  }

  /* ----- 디자인 ----- */
  const COLOR_LABELS = { primary: '메인 색 (버튼)', secondary: '보조 색 (하이라이트)', accent: '포인트 색 (링크·배너)', pink: '라벤더 강조 (태그)', background: '배경 색', card: '카드 색', text: '글자·외곽선 색' };

  async function renderTheme() {
    const doc = await loadDoc('theme');
    const t = doc.draft;
    const colorInputs = Object.keys(COLOR_LABELS).map((k) => `
      <div class="swatch"><input type="color" name="c_${k}" value="${esc(t.colors[k])}" aria-label="${esc(COLOR_LABELS[k])}" />
        <div><b>${esc(COLOR_LABELS[k])}</b><div class="muted small">${esc(t.colors[k])}</div></div></div>`).join('');
    $('#main').innerHTML = `
      ${docBar('theme', doc)}
      <form id="theme-form" data-form="theme">
        <div class="grid2">
          <div class="card">
            <h3>🎨 색상</h3>
            <div class="swatch-grid">${colorInputs}</div>
          </div>
          <div class="card">
            <h3>🔤 글꼴 · 모양</h3>
            ${field('글꼴', sel('font', FONTS, t.font.family), '이 글꼴은 Google Fonts 에서 불러옵니다.')}
            ${field(`기본 글자 크기: ${t.font.baseSize}px`, `<input type="range" min="12" max="24" name="baseSize" value="${t.font.baseSize}" />`)}
            ${field(`모서리 둥글기: ${t.radius}px`, `<input type="range" min="0" max="40" name="radius" value="${t.radius}" />`)}
            ${field('그림자 스타일', sel('shadow', [['thick', '굵은 그림자 (기본)'], ['soft', '부드러운 그림자'], ['none', '없음']], t.shadow))}
          </div>
        </div>
        <div class="card">
          <h3>👀 실시간 미리보기</h3>
          <div class="preview-box" id="theme-preview">
            <h2 style="margin:0 0 6px">오늘 뭐 먹지?</h2>
            <p style="margin:0 0 10px">메뉴 추천 미리보기 문장입니다.</p>
            <span class="pv-chip">매운맛</span><span class="pv-chip">혼밥</span>
            <div><span class="pv-btn">메뉴 고르러 가기</span></div>
            <div class="pv-card"><b>김치찌개 🍲</b><br>9,000원 · 480kcal</div>
          </div>
          <div class="dlg-actions" style="justify-content:flex-start"><button class="btn btn-primary" type="submit">디자인 저장</button>
            <button class="btn" type="button" data-act="theme-reset">기본값으로 되돌리기</button></div>
        </div>
      </form>`;
    updateThemePreview();
  }

  function themeFromForm(form) {
    const f = readForm(form);
    const colors = {};
    Object.keys(COLOR_LABELS).forEach((k) => { colors[k] = f[`c_${k}`]; });
    return { colors, font: { family: f.font, baseSize: f.baseSize }, radius: f.radius, shadow: f.shadow };
  }

  function updateThemePreview() {
    const form = $('#theme-form');
    const box = $('#theme-preview');
    if (!form || !box) return;
    const t = themeFromForm(form);
    const s = box.style;
    s.setProperty('--pv-bg', t.colors.background); s.setProperty('--pv-text', t.colors.text);
    s.setProperty('--pv-primary', t.colors.primary); s.setProperty('--pv-secondary', t.colors.secondary);
    s.setProperty('--pv-card', t.colors.card); s.setProperty('--pv-radius', t.radius + 'px');
    s.setProperty('--pv-font', `'${t.font.family}', 'Noto Sans KR', sans-serif`); s.setProperty('--pv-size', t.font.baseSize + 'px');
    box.querySelector('.pv-card').style.boxShadow = t.shadow === 'none' ? 'none' : t.shadow === 'soft' ? '0 10px 24px rgba(0,0,0,.15)' : `4px 4px 0 ${t.colors.text}`;
    box.querySelector('h2').style.color = t.colors.primary;
    box.querySelector('h2').style.textShadow = `2px 2px 0 ${t.colors.secondary}`;
  }

  /* ----- 사이트 정보 ----- */
  async function renderSite() {
    const doc = await loadDoc('site');
    const s = doc.draft;
    $('#main').innerHTML = `
      ${docBar('site', doc)}
      <form class="card" data-form="site">
        ${field('사이트 이름', txt('name', s.name, true))}
        ${field('슬로건', txt('tagline', s.tagline || ''))}
        ${imageField('logo', s.logo || '/assets/logo.png', '로고 이미지 (정사각형 권장, 헤더·카드에 사용)')}
        ${field('푸터 문구', area('footer', s.footer || ''))}
        ${field('문의 이메일', txt('contact', s.contact || ''))}
        <button class="btn btn-primary" type="submit">저장 (자동 임시저장)</button>
      </form>`;
  }

  /* ----- 메뉴 DB ----- */
  const foodFields = (f = {}) => `
    <div class="grid2">
      ${field('메뉴 이름 *', txt('name', f.name || '', true))}
      ${field('카테고리', sel('category', S.opts.categories, f.category || '한식'))}
      ${field('이모지', txt('emoji', f.emoji || '🍽️'))}
      ${field('가격 (원)', `<input class="input" type="number" min="0" step="500" name="price" value="${f.price || 9000}" />`)}
      ${field('열량 (kcal, 예시값)', `<input class="input" type="number" min="0" name="kcal" value="${f.kcal || 500}" />`)}
      ${field('포만감 (1~5)', sel('satiety', [1, 2, 3, 4, 5], f.satiety || 3))}
    </div>
    ${field('맛 태그', multi('tastes', S.opts.tastes, f.tastes || []))}
    ${field('식사 상황', multi('situations', S.opts.situations, f.situations || []))}
    ${field('기분', multi('moods', S.opts.moods, f.moods || []))}
    ${field('설명', area('desc', f.desc || ''))}
    ${imageField('image', f.image || '', '음식 사진 (선택)')}
    <label class="check"><input type="checkbox" name="visible" ${f.visible !== false ? 'checked' : ''} /> 추천·목록에 표시</label>`;

  function foodRowHtml(f, i) {
    return `<tr data-search="${esc((f.name + ' ' + f.category + ' ' + (f.tastes || []).join(' ')).toLowerCase())}">
      <td>${f.image ? `<img class="thumb" src="${esc(f.image)}" alt="" />` : `<div class="thumb">${esc(f.emoji)}</div>`}</td>
      <td><b>${esc(f.name)}</b><div class="muted small">${esc((f.tastes || []).join(', '))}</div></td>
      <td>${esc(f.category)}</td><td>${won(f.price)}</td><td>${f.kcal} kcal</td><td>${'★'.repeat(f.satiety || 0)}</td>
      <td><label class="switch"><input type="checkbox" data-change="toggle" data-key="foods" data-idx="${i}" ${f.visible !== false ? 'checked' : ''} /><span></span></label></td>
      <td class="row"><button class="btn btn-sm" data-act="food-edit" data-idx="${i}">편집</button>
        <button class="btn btn-sm btn-danger" data-act="food-del" data-idx="${i}">삭제</button></td></tr>`;
  }

  async function renderFoods() {
    const doc = await loadDoc('foods');
    $('#main').innerHTML = `
      ${docBar('foods', doc)}
      <div class="card">
        <div class="card-head"><div class="row"><input class="input" id="food-search" placeholder="메뉴·태그 검색" style="max-width:280px" />
          <span class="muted small" id="food-count">${doc.draft.length}개</span></div>
          <button class="btn btn-primary" data-act="food-add">+ 메뉴 추가</button></div>
        <div class="table-wrap"><table><thead><tr><th>사진</th><th>메뉴</th><th>분류</th><th>가격</th><th>열량</th><th>포만감</th><th>표시</th><th>관리</th></tr></thead>
        <tbody id="food-body">${doc.draft.map(foodRowHtml).join('') || '<tr><td colspan="8" class="empty">등록된 메뉴가 없어요.</td></tr>'}</tbody></table></div>
      </div>`;
    $('#food-search').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      let n = 0;
      document.querySelectorAll('#food-body tr[data-search]').forEach((tr) => {
        const show = !q || tr.dataset.search.includes(q);
        tr.hidden = !show; if (show) n++;
      });
      $('#food-count').textContent = `${n}개 표시`;
    });
  }

  /* ----- 꿀조합 ----- */
  async function renderCombos() {
    const doc = await loadDoc('combos');
    $('#main').innerHTML = `
      ${docBar('combos', doc)}
      <div class="card">
        <div class="card-head"><h3>꿀조합 (메인 + 사이드 + 음료)</h3><button class="btn btn-primary" data-act="combo-add">+ 조합 추가</button></div>
        <div class="table-wrap"><table><thead><tr><th>이모지</th><th>조합 이름</th><th>메인 / 사이드 / 음료</th><th>상황</th><th>관리</th></tr></thead>
        <tbody>${doc.draft.map((c, i) => `<tr><td style="font-size:24px">${esc(c.emoji)}</td><td><b>${esc(c.title)}</b><div class="muted small">${esc(c.reason)}</div></td>
          <td>${esc(c.main)} + ${esc(c.side)} + ${esc(c.drink)}</td><td>${(c.situations || []).map((x) => `<span class="pill pill-muted">${esc(x)}</span>`).join(' ')}</td>
          <td class="row"><button class="btn btn-sm" data-act="combo-edit" data-idx="${i}">편집</button><button class="btn btn-sm btn-danger" data-act="combo-del" data-idx="${i}">삭제</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">꿀조합이 없어요.</td></tr>'}</tbody></table></div>
      </div>`;
  }

  /* ----- AI 말투 ----- */
  async function renderPersonas() {
    const doc = await loadDoc('personas');
    $('#main').innerHTML = `
      ${docBar('personas', doc)}
      <div class="help-box">💬 추천 결과를 전달하는 말투입니다. 오프닝과 클로징 문장을 자유롭게 바꿀 수 있어요.</div>
      <div class="card"><div class="card-head"><h3>말투 목록</h3><button class="btn btn-primary" data-act="persona-add">+ 말투 추가</button></div>
      <div class="grid2">${doc.draft.map((p, i) => `
        <div class="card" style="margin:0"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(p.emoji)} ${esc(p.name)}</h3>
          <div class="row"><button class="btn btn-sm" data-act="persona-edit" data-idx="${i}">편집</button><button class="btn btn-sm btn-danger" data-act="persona-del" data-idx="${i}">삭제</button></div></div>
          <p class="small" style="margin:8px 0 0">📝 ${esc(p.opener)}</p><p class="small muted" style="margin:4px 0 0">🔚 ${esc(p.closer)}</p></div>`).join('')}</div></div>`;
  }

  function personaForm(p = {}) {
    return field('이름 *', txt('name', p.name || '', true)) + field('이모지', txt('emoji', p.emoji || '💬'))
      + field('오프닝 문장', area('opener', p.opener || '')) + field('클로징 문장', area('closer', p.closer || ''));
  }

  /* ----- 게시판 ----- */
  let postFilter = 'all';
  async function renderPosts() {
    const d = await api(`/api/admin/posts${postFilter !== 'all' ? `?status=${postFilter}` : ''}`);
    const tabs = [['all', '전체'], ['draft', '임시저장'], ['pending', '승인 대기'], ['published', '게시됨']];
    const rows = d.items.map((p) => `<tr>
        <td><b>${p.pinned ? '📌 ' : ''}${esc(p.title)}</b><div class="muted small">${esc(p.body).slice(0, 60)}</div></td>
        <td><span class="tag">${esc(p.category)}</span></td>
        <td>${{ draft: '<span class="pill pill-draft">임시저장</span>', pending: '<span class="pill pill-pending">승인 대기</span>', published: '<span class="pill pill-published">게시됨</span>' }[p.status]}</td>
        <td>${esc(p.author)}</td><td>${fmt(p.updatedAt)}</td>
        <td class="row">
          <button class="btn btn-sm" data-act="post-edit" data-id="${p.id}">편집</button>
          ${p.status === 'draft' && can('request') ? `<button class="btn btn-sm" data-act="post-request" data-id="${p.id}">검수 요청</button>` : ''}
          ${p.status === 'pending' && can('publish') ? `<button class="btn btn-sm btn-ok" data-act="post-publish" data-id="${p.id}">승인·게시</button><button class="btn btn-sm btn-danger" data-act="post-reject" data-id="${p.id}">반려</button>` : ''}
          ${can('edit') ? `<button class="btn btn-sm btn-danger" data-act="post-del" data-id="${p.id}">삭제</button>` : ''}
        </td></tr>`).join('');
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>게시판</h2><p>공지·이벤트·안내글을 작성합니다. 편집자가 작성한 글은 관리자 승인 후 게시됩니다.</p></div>
        ${can('edit') ? '<button class="btn btn-primary" data-act="post-new">+ 새 글 작성</button>' : ''}</div>
      <div class="tabs" role="tablist">${tabs.map(([v, l]) => `<button class="tab" role="tab" aria-selected="${postFilter === v}" data-act="post-filter" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="card"><div class="table-wrap"><table><thead><tr><th>제목</th><th>분류</th><th>상태</th><th>작성자</th><th>수정일</th><th>관리</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty">해당하는 글이 없어요.</td></tr>'}</tbody></table></div></div>`;
  }

  async function postForm(p = {}) {
    const d = await api('/api/admin/posts').catch(() => ({ categories: ['공지', '이벤트', '안내', '메뉴제안', '기타'] }));
    const cats = d.categories || [];
    openDialog(p.id ? '글 편집' : '새 글 작성', `<form class="modal-form">
      ${field('제목 *', txt('title', p.title || '', true))}
      ${field('분류', sel('category', cats, p.category || '공지'))}
      ${field('본문', area('body', p.body || ''))}
      ${imageField('image', p.image || '', '첨부 이미지 (선택)')}
      <label class="check"><input type="checkbox" name="pinned" ${p.pinned ? 'checked' : ''} /> 상단 고정</label></form>`,
      async (v) => {
        const body = { title: v.title, category: v.category, body: v.body, image: v.image, pinned: v.pinned };
        if (p.id) await api(`/api/admin/posts/${p.id}`, { method: 'PUT', body });
        else await api('/api/admin/posts', { method: 'POST', body });
        toast(p.id ? '글을 수정했어요. (편집자 수정 시 승인 대기로 전환됩니다)' : '글을 임시저장했어요. 검수 요청을 눌러 주세요.');
        renderPosts();
      }, '저장');
  }

  /* ----- 미디어 ----- */
  async function renderMedia() {
    const d = await api('/api/admin/uploads');
    $('#main').innerHTML = `
      <div class="card">
        <div class="card-head"><h3>이미지 업로드</h3><span class="muted small">PNG·JPG·GIF·WEBP / 3MB 이하 · 실제 이미지 파일만 허용</span></div>
        ${can('edit') ? '<input type="file" id="media-file" accept="image/png,image/jpeg,image/gif,image/webp" class="input" style="max-width:360px" />' : '<p class="muted">업로드 권한이 없습니다.</p>'}
      </div>
      <div class="card"><h3>업로드된 이미지 (${d.items.length})</h3>
        <div class="media-grid">${d.items.map((u) => `<div class="media-item"><img src="${esc(u.url)}" alt="${esc(u.name)}" />
          <div class="meta"><div class="nm">${esc(u.name)}</div>${(u.size / 1024).toFixed(0)} KB</div>
          <div class="acts"><button class="btn btn-sm" data-act="media-copy" data-url="${esc(u.url)}">주소 복사</button>
          ${can('edit') ? `<button class="btn btn-sm btn-danger" data-act="media-del" data-id="${u.id}">삭제</button>` : ''}</div></div>`).join('') || '<div class="empty">이미지가 없어요.</div>'}</div></div>`;
    const input = $('#media-file');
    if (input) input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) return toast('이미지는 3MB 이하만 가능해요.', true);
      const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
      try { await api('/api/admin/uploads', { method: 'POST', body: { name: file.name, dataUrl } }); toast('업로드 완료'); renderMedia(); }
      catch (err) { toast(err.message, true); }
    };
  }

  /* ----- 승인 관리 ----- */
  async function renderApprovals() {
    const docs = (await api('/api/admin/docs')).items;
    const posts = (await api('/api/admin/posts?status=pending')).items;
    const subs = (await api('/api/admin/submissions?status=pending')).items;
    const pendingDocs = docs.filter((d) => d.status === 'pending');
    const draftDocs = docs.filter((d) => d.status === 'draft');
    S.pending = pendingDocs.length + posts.length + subs.length; buildSideNav();
    const docRow = (d, pend) => `<tr><td><b>${esc(d.label)}</b></td><td>${statusPill(d.status)}</td><td>${fmt(d.updatedAt)}</td><td class="row">
      <a class="btn btn-sm" href="/?preview=1" target="_blank" rel="noopener">미리보기</a>
      ${pend && can('publish') ? `<button class="btn btn-sm btn-ok" data-act="doc-publish" data-key="${d.key}">승인·게시</button><button class="btn btn-sm btn-danger" data-act="doc-reject" data-key="${d.key}">반려</button>` : ''}
      ${!pend && can('request') ? `<button class="btn btn-sm" data-act="doc-request" data-key="${d.key}">검수 요청</button>` : ''}
      <a class="btn btn-sm" href="#${d.key === 'foods' ? 'foods' : d.key === 'sections' ? 'sections' : d.key}">편집으로</a></td></tr>`;
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>승인 관리</h2><p>편집자가 요청한 변경을 확인하고 게시(승인)하거나 반려합니다.</p></div></div>
      <div class="card"><h3>📝 승인 대기 콘텐츠 (${pendingDocs.length})</h3>
        <div class="table-wrap"><table><thead><tr><th>항목</th><th>상태</th><th>최종 수정</th><th>처리</th></tr></thead>
        <tbody>${pendingDocs.map((d) => docRow(d, true)).join('') || '<tr><td colspan="4" class="empty">승인 대기 콘텐츠가 없어요.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h3>✏️ 임시저장 중인 콘텐츠 (${draftDocs.length})</h3><p class="muted small">아직 검수 요청 전인 변경 사항입니다.</p>
        <div class="table-wrap"><table><thead><tr><th>항목</th><th>상태</th><th>최종 수정</th><th>처리</th></tr></thead>
        <tbody>${draftDocs.map((d) => docRow(d, false)).join('') || '<tr><td colspan="4" class="empty">없어요.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h3>🙋 이용자 제안 (${subs.length})</h3><p class="muted small">메뉴·꿀조합 제안입니다. 승인하면 홈페이지에 바로 공개됩니다.</p>
        <div class="table-wrap"><table><thead><tr><th>종류</th><th>내용</th><th>닉네임</th><th>제출 시각</th><th>처리</th></tr></thead>
        <tbody>${subs.map((x) => { const p = x.payload; const isMenu = x.kind === 'menu';
          const desc = isMenu ? `${esc(p.emoji)} <b>${esc(p.name)}</b> · ${esc(p.category)} · ${won(p.price)} · ${p.kcal}kcal · 맛 ${esc((p.tastes || []).join('/'))} · ${esc((p.situations || []).join('/'))}` : `${esc(p.emoji)} <b>${esc(p.title)}</b>: ${esc(p.main)} + ${esc(p.side || '-')} + ${esc(p.drink || '-')} · ${esc((p.situations || []).join('/'))}`;
          return `<tr><td>${isMenu ? '메뉴' : '꿀조합'}</td><td>${desc}${isMenu && p.desc ? `<div class="muted small">${esc(p.desc)}</div>` : ''}</td><td>${esc(x.nickname)}</td><td>${fmt(x.createdAt)}</td>
            <td class="row">${can('publish') ? `<button class="btn btn-sm btn-ok" data-act="sub-approve" data-id="${x.id}">승인·공개</button><button class="btn btn-sm btn-danger" data-act="sub-reject" data-id="${x.id}">반려</button>` : '<span class="muted">관리자 승인 대기</span>'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">승인 대기 제안이 없어요.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h3>📋 승인 대기 게시글·메뉴 제안 (${posts.length})</h3>
        <div class="table-wrap"><table><thead><tr><th>제목</th><th>분류</th><th>작성자</th><th>처리</th></tr></thead>
        <tbody>${posts.map((p) => `<tr><td><b>${esc(p.title)}</b><div class="muted small">${esc(p.body).slice(0, 80)}</div></td><td>${esc(p.category)}</td><td>${esc(p.author)}</td>
          <td class="row">${can('publish') ? `<button class="btn btn-sm btn-ok" data-act="post-publish" data-id="${p.id}">승인·게시</button><button class="btn btn-sm btn-danger" data-act="post-reject" data-id="${p.id}">반려</button>` : '<span class="muted">관리자 승인 대기</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">없어요.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ----- 변경 이력 ----- */
  async function renderHistory() {
    const keys = Object.keys(DOC_LABEL);
    const key = S.historyKey || 'foods';
    const v = await api(`/api/admin/docs/${key}/versions`);
    const audit = can('audit') ? (await api('/api/admin/audit?limit=200')).items : [];
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>변경 이력·버전 복원</h2><p>게시할 때마다 이전 게시본이 자동 보관됩니다. 복원하면 임시저장본으로 불러오며, 다시 게시해야 반영돼요.</p></div></div>
      <div class="card"><div class="card-head"><h3>버전 이력</h3>
        <select class="select" style="max-width:260px" data-change="history-key">${keys.map((k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${DOC_LABEL[k]}</option>`).join('')}</select></div>
        <div class="table-wrap"><table><thead><tr><th>보관 시각</th><th>메모</th><th>복원</th></tr></thead><tbody>
        ${v.items.map((x) => `<tr><td>${fmt(x.created_at)}</td><td>${esc(x.note)}</td><td>${can('publish') ? `<button class="btn btn-sm" data-act="version-restore" data-id="${x.id}">이 버전으로 복원</button>` : '-'}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">보관된 버전이 없어요. 처음 게시하면 생성됩니다.</td></tr>'}
        </tbody></table></div></div>
      ${can('audit') ? `<div class="card"><div class="card-head"><h3>작업 기록 (최근 200건)</h3><input class="input" id="audit-q" placeholder="검색 (사용자·대상)" style="max-width:260px" /></div>
        <div class="table-wrap"><table id="audit-table"><thead><tr><th>시각</th><th>사용자</th><th>작업</th><th>대상</th><th>상세</th></tr></thead><tbody>
        ${audit.map((a) => `<tr data-q="${esc((a.username + ' ' + a.target + ' ' + (ACT[a.action] || a.action)).toLowerCase())}"><td>${fmt(a.created_at)}</td><td>${esc(a.username)}</td><td>${esc(ACT[a.action] || a.action)}</td><td>${esc(a.target)}</td><td class="muted small">${esc(a.detail)}</td></tr>`).join('')}
        </tbody></table></div></div>` : ''}`;
    const q = $('#audit-q');
    if (q) q.addEventListener('input', () => {
      const s = q.value.trim().toLowerCase();
      document.querySelectorAll('#audit-table tbody tr').forEach((tr) => { tr.hidden = !!s && !tr.dataset.q.includes(s); });
    });
  }

  /* ----- 사용자 · 권한 ----- */
  async function renderUsers() {
    const d = await api('/api/admin/users');
    const matrix = d.roles.map((r) => `<tr><td><b>${esc(r.label)}</b></td>${Object.keys(PERM_LABEL).map((p) => `<td class="${r.perms.includes(p) ? 'perm-yes' : 'perm-no'}">${r.perms.includes(p) ? '✔' : '–'}</td>`).join('')}</tr>`).join('');
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>사용자·권한</h2><p>역할별로 할 수 있는 작업이 달라집니다. 최고관리자는 최소 1명 있어야 해요.</p></div></div>
      <div class="card"><div class="card-head"><h3>사용자 목록</h3><button class="btn btn-primary" data-act="user-add">+ 사용자 추가</button></div>
        <div class="table-wrap"><table><thead><tr><th>아이디</th><th>표시 이름</th><th>권한</th><th>사용</th><th>가입일</th><th>관리</th></tr></thead><tbody>
        ${d.items.map((u) => `<tr><td><b>${esc(u.username)}</b>${S.me.id === u.id ? ' <span class="pill pill-muted">나</span>' : ''}</td><td>${esc(u.displayName)}</td>
          <td><select class="select" style="width:auto" data-change="user-role" data-id="${u.id}">${d.roles.map((r) => `<option value="${r.value}" ${r.value === u.role ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></td>
          <td><label class="switch"><input type="checkbox" data-change="user-active" data-id="${u.id}" ${u.active ? 'checked' : ''} /><span></span></label></td>
          <td>${fmt(u.createdAt)}</td><td><button class="btn btn-sm" data-act="user-pw" data-id="${u.id}" data-name="${esc(u.username)}">비밀번호 변경</button></td></tr>`).join('')}
        </tbody></table></div></div>
      <div class="card"><h3>권한 설명</h3>
        <div class="table-wrap"><table><thead><tr><th>역할</th>${Object.values(PERM_LABEL).map((l) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${matrix}</tbody></table></div>
        <p class="muted small">· 편집자: 임시저장·글 작성은 가능하지만 게시(승인)는 할 수 없습니다. · 열람자: 보기만 가능합니다.</p></div>`;
  }

  /* ----- 백업 · 복구 ----- */
  async function renderBackup() {
    const d = await api('/api/admin/backups');
    $('#main').innerHTML = `
      <div class="page-head"><div><h2>백업·복구</h2><p>데이터베이스 전체를 백업합니다. 복구하면 콘텐츠·게시글이 백업 시점으로 되돌아가며, 복구 전 현재 상태가 자동 백업됩니다.</p></div></div>
      <div class="help-box">💡 권장: 정기적으로(예: 주 1회) 백업을 만들고, 백업 파일을 다운로드해 외부 드라이브에도 보관하세요.</div>
      <div class="card"><div class="row">
        <button class="btn btn-primary" data-act="backup-create">💾 지금 백업 만들기</button>
        <a class="btn" href="/api/admin/export">📄 콘텐츠를 JSON으로 내보내기</a></div></div>
      <div class="card"><h3>백업 목록</h3><div class="table-wrap"><table><thead><tr><th>파일 이름</th><th>크기</th><th>생성 시각</th><th>관리</th></tr></thead><tbody>
        ${d.items.map((b) => `<tr><td>${esc(b.name)}</td><td>${(b.size / 1024).toFixed(0)} KB</td><td>${fmt(b.createdAt)}</td><td class="row">
          <a class="btn btn-sm" href="/api/admin/backups/${encodeURIComponent(b.name)}/download">다운로드</a>
          <button class="btn btn-sm btn-ok" data-act="backup-restore" data-name="${esc(b.name)}">복구</button>
          <button class="btn btn-sm btn-danger" data-act="backup-del" data-name="${esc(b.name)}">삭제</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">백업이 없어요.</td></tr>'}
      </tbody></table></div></div>`;
  }

  /* ========================= 이벤트 ========================= */

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-close-dlg]')) return $('#dlg').close();
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const key = el.dataset.key;
    const idx = Number(el.dataset.idx);
    try {
      switch (act) {
        case 'logout':
          await api('/api/auth/logout', { method: 'POST' });
          location.reload(); return;
        case 'doc-request': {
          S.docs[key] = await api(`/api/admin/docs/${key}/request`, { method: 'POST' });
          toast('검수 요청을 보냈어요. 관리자가 승인하면 게시됩니다.'); break;
        }
        case 'doc-publish': {
          if (!confirm('승인하면 실제 홈페이지에 바로 반영됩니다. 계속할까요?')) return;
          S.docs[key] = await api(`/api/admin/docs/${key}/publish`, { method: 'POST' });
          toast('게시되었어요! 홈페이지에 반영됐습니다.'); break;
        }
        case 'doc-reject': {
          const reason = prompt('반려 사유를 입력하세요 (선택)') ?? '';
          S.docs[key] = await api(`/api/admin/docs/${key}/reject`, { method: 'POST', body: { reason } });
          toast('반려했어요. 편집자에게 임시저장 상태로 돌아갑니다.'); break;
        }
        case 'move': {
          const dir = Number(el.dataset.dir);
          const doc = await loadDoc(key);
          const list = doc.draft.slice();
          const j = idx + dir;
          if (j < 0 || j >= list.length) return;
          [list[idx], list[j]] = [list[j], list[idx]];
          await commit(key, list, '순서를 바꿨어요');
          break;
        }
        case 'section-edit': {
          const doc = await loadDoc('sections');
          return sectionEditor(doc.draft[idx]);
        }
        case 'section-del': {
          if (!confirm('이 섹션을 삭제할까요? 되돌릴 수 없습니다.')) return;
          const doc = await loadDoc('sections');
          await commit('sections', doc.draft.filter((_, i) => i !== idx), '섹션을 삭제했어요');
          return renderSections();
        }
        case 'section-add': {
          return openDialog('텍스트/배너 섹션 추가', `<form class="modal-form">
            ${field('종류', sel('type', [['text', '텍스트 블록'], ['banner', '프로모션 배너']], 'text'))}
            ${field('관리용 이름 *', txt('label', '새 섹션', true))}
            ${field('제목', txt('title', ''))}${field('내용', area('subtitle', ''))}
            ${field('버튼 글자', txt('buttonText', ''))}${field('버튼 링크', txt('buttonLink', ''))}</form>`,
            async (v) => {
              const doc = await loadDoc('sections');
              const item = { id: uid('sec'), type: v.type, label: v.label, title: v.title, subtitle: v.subtitle, text: v.subtitle, buttonText: v.buttonText, buttonLink: v.buttonLink, image: '', visible: true };
              await commit('sections', [...doc.draft, item], '섹션을 추가했어요');
              renderSections();
            });
        }
        case 'nav-add': {
          const doc = await loadDoc('nav');
          const sections = (await loadDoc('sections')).draft;
          await commit('nav', [...doc.draft, { id: uid('nav'), label: '새 메뉴', target: sections[0] ? sections[0].id : '', visible: true }], '메뉴를 추가했어요');
          return renderNav();
        }
        case 'nav-del': {
          if (!confirm('이 메뉴를 삭제할까요?')) return;
          const doc = await loadDoc('nav');
          await commit('nav', doc.draft.filter((_, i) => i !== idx), '메뉴를 삭제했어요');
          return renderNav();
        }
        case 'theme-reset': {
          if (!confirm('디자인을 처음 기본값으로 되돌릴까요? (임시저장 후 게시해야 반영됩니다)')) return;
          await commit('theme', {
            colors: { primary: '#FFA3C9', secondary: '#FFEB8C', accent: '#A5DEFF', pink: '#A8EED8', background: '#FFFFFF', card: '#FFFFFF', text: '#5E4B6E' },
            font: { family: 'Jua', baseSize: 17 }, radius: 18, shadow: 'thick',
          }, '기본 디자인으로 되돌렸어요');
          return renderTheme();
        }
        case 'food-add':
          return openDialog('메뉴 추가', `<form class="modal-form">${foodFields()}</form>`, async (v) => saveFood(v, null), '추가');
        case 'food-edit': {
          const doc = await loadDoc('foods');
          const f = doc.draft[idx];
          return openDialog('메뉴 편집', `<form class="modal-form">${foodFields(f)}</form>`, async (v) => saveFood(v, f.id));
        }
        case 'food-del': {
          if (!confirm('이 메뉴를 삭제할까요?')) return;
          const doc = await loadDoc('foods');
          await commit('foods', doc.draft.filter((_, i) => i !== idx), '메뉴를 삭제했어요');
          return renderFoods();
        }
        case 'combo-add':
          return openDialog('꿀조합 추가', `<form class="modal-form">${comboForm()}</form>`, async (v) => saveCombo(v, null));
        case 'combo-edit': {
          const c = (await loadDoc('combos')).draft[idx];
          return openDialog('꿀조합 편집', `<form class="modal-form">${comboForm(c)}</form>`, async (v) => saveCombo(v, c.id));
        }
        case 'combo-del': {
          if (!confirm('이 꿀조합을 삭제할까요?')) return;
          const doc = await loadDoc('combos');
          await commit('combos', doc.draft.filter((_, i) => i !== idx), '삭제했어요');
          return renderCombos();
        }
        case 'persona-add':
          return openDialog('말투 추가', `<form class="modal-form">${personaForm()}</form>`, async (v) => {
            const doc = await loadDoc('personas');
            await commit('personas', [...doc.draft, { id: uid('persona'), ...v }], '말투를 추가했어요');
            renderPersonas();
          });
        case 'persona-edit': {
          const p = (await loadDoc('personas')).draft[idx];
          return openDialog('말투 편집', `<form class="modal-form">${personaForm(p)}</form>`, async (v) => {
            const doc = await loadDoc('personas');
            await commit('personas', doc.draft.map((x) => (x.id === p.id ? { ...x, ...v } : x)));
            renderPersonas();
          });
        }
        case 'persona-del': {
          if (!confirm('이 말투를 삭제할까요?')) return;
          const doc = await loadDoc('personas');
          await commit('personas', doc.draft.filter((_, i) => i !== idx), '삭제했어요');
          return renderPersonas();
        }
        case 'post-filter':
          postFilter = el.dataset.v; return renderPosts();
        case 'post-new':
          return postForm({});
        case 'post-edit': {
          const d = await api('/api/admin/posts');
          return postForm(d.items.find((p) => String(p.id) === el.dataset.id) || {});
        }
        case 'post-request':
          await api(`/api/admin/posts/${el.dataset.id}/request`, { method: 'POST' }); toast('검수 요청했어요.'); return renderPosts();
        case 'sub-approve':
          if (!confirm('승인하면 홈페이지 메뉴·꿀조합에 바로 공개됩니다. 계속할까요?')) return;
          await api(`/api/admin/submissions/${el.dataset.id}/approve`, { method: 'POST' }); toast('승인했어요. 홈페이지에 공개됐습니다.');
          return renderApprovals();
        case 'sub-reject': {
          const reason = prompt('반려 사유를 입력하세요 (선택)') ?? '';
          await api(`/api/admin/submissions/${el.dataset.id}/reject`, { method: 'POST', body: { reason } }); toast('반려했어요.');
          return renderApprovals();
        }
        case 'post-publish':
          if (!confirm('이 글을 게시할까요?')) return;
          await api(`/api/admin/posts/${el.dataset.id}/publish`, { method: 'POST' }); toast('게시했어요.');
          return (S.route === 'approvals' ? renderApprovals() : renderPosts());
        case 'post-reject':
          await api(`/api/admin/posts/${el.dataset.id}/reject`, { method: 'POST' }); toast('반려했어요. 임시저장 상태로 돌아갑니다.');
          return (S.route === 'approvals' ? renderApprovals() : renderPosts());
        case 'post-del':
          if (!confirm('이 글을 삭제할까요? 되돌릴 수 없습니다.')) return;
          await api(`/api/admin/posts/${el.dataset.id}`, { method: 'DELETE' }); toast('삭제했어요.');
          return renderPosts();
        case 'pick-image': {
          const target = el.dataset.target;
          return openMediaPicker((url) => {
            const input = $(`#dlg-box input[name="${target}"]`);
            if (input) input.value = url;
            const img = $(`#img-prev-${target}`);
            if (img) { img.src = url; img.style.display = ''; }
            if (target === 'logo' || target === 'image') toast('이미지를 선택했어요. 저장을 눌러 주세요.');
          });
        }
        case 'clear-image': {
          const target = el.dataset.target;
          const input = $(`#dlg-box input[name="${target}"]`);
          if (input) input.value = '';
          const img = $(`#img-prev-${target}`);
          if (img) img.style.display = 'none';
          return;
        }
        case 'media-copy':
          await navigator.clipboard.writeText(location.origin + el.dataset.url).catch(() => {});
          return toast('주소를 복사했어요.');
        case 'media-del':
          if (!confirm('이미지를 삭제할까요? 사용 중인 곳에서는 깨져 보일 수 있어요.')) return;
          await api(`/api/admin/uploads/${el.dataset.id}`, { method: 'DELETE' }); toast('삭제했어요.');
          return renderMedia();
        case 'doc-view':
          return;
        case 'version-restore': {
          if (!confirm('선택한 버전을 임시저장본으로 불러올까요? 게시 전까지 홈페이지는 바뀌지 않습니다.')) return;
          await api(`/api/admin/versions/${el.dataset.id}/restore`, { method: 'POST' });
          S.docs = {}; toast('버전을 불러왔어요. 확인 후 게시하세요.');
          return renderHistory();
        }
        case 'user-add':
          return openDialog('사용자 추가', `<form class="modal-form">
            ${field('아이디 * (영문·숫자, 3~30자)', txt('username', '', true))}
            ${field('표시 이름', txt('displayName', ''))}
            ${field('초기 비밀번호 * (8자 이상)', `<input class="input" type="password" name="password" required minlength="8" />`)}
            ${field('권한', sel('role', [['editor', '편집자'], ['viewer', '열람자'], ['admin', '최고관리자']], 'editor'))}</form>`,
            async (v) => {
              await api('/api/admin/users', { method: 'POST', body: v });
              toast('사용자를 추가했어요.'); renderUsers();
            }, '추가');
        case 'user-pw': {
          const id = el.dataset.id;
          return openDialog(`비밀번호 변경 · ${el.dataset.name}`, `<form class="modal-form">${field('새 비밀번호 (8자 이상)', `<input class="input" type="password" name="password" required minlength="8" />`)}</form>`,
            async (v) => { await api(`/api/admin/users/${id}`, { method: 'PUT', body: { password: v.password } }); toast('비밀번호를 바꿨어요. 해당 사용자는 다시 로그인해야 합니다.'); });
        }
        case 'backup-create':
          await api('/api/admin/backups', { method: 'POST' }); toast('백업을 만들었어요.'); return renderBackup();
        case 'backup-del':
          if (!confirm(`백업 파일 ${el.dataset.name} 을(를) 삭제할까요?`)) return;
          await api(`/api/admin/backups/${encodeURIComponent(el.dataset.name)}`, { method: 'DELETE' }); toast('삭제했어요.');
          return renderBackup();
        case 'backup-restore': {
          const name = el.dataset.name;
          return openDialog('백업 복구', `<p>⚠️ <b>${esc(name)}</b> 시점으로 콘텐츠와 게시글이 되돌아갑니다. 복구 전 현재 상태는 자동 백업됩니다.</p>
            ${field('확인을 위해 RESTORE 를 입력하세요', txt('confirm', '', true))}`,
            async (v) => {
              await api(`/api/admin/backups/${encodeURIComponent(name)}/restore`, { method: 'POST', body: { confirm: v.confirm } });
              S.docs = {}; toast('복구했어요.'); renderBackup();
            }, '복구 실행');
        }
        default:
          return;
      }
      if (S.route === 'approvals') renderApprovals();
      else if (S.route === 'sections') renderSections();
      else if (S.route === 'nav') renderNav();
      else if (S.route === 'theme') renderTheme();
      else if (S.route === 'site') renderSite();
      else if (S.route === 'foods') renderFoods();
      else if (S.route === 'combos') renderCombos();
      else if (S.route === 'personas') renderPersonas();
      else if (S.route === 'history') renderHistory();
      refreshPending();
    } catch (err) {
      if (!/로그인/.test(err.message)) toast(err.message, true);
    }
  });

  function comboForm(c = {}) {
    return field('조합 이름 *', txt('title', c.title || '', true)) + `<div class="grid2">${field('이모지', txt('emoji', c.emoji || '🍽️'))}
      ${field('메인', txt('main', c.main || ''))}${field('사이드', txt('side', c.side || ''))}${field('음료', txt('drink', c.drink || ''))}</div>`
      + field('어울리는 상황', multi('situations', S.opts.situations, c.situations || []))
      + field('추천 이유', area('reason', c.reason || ''));
  }

  async function saveFood(v, id) {
    const doc = await loadDoc('foods');
    const item = { name: v.name, category: v.category, emoji: v.emoji, price: v.price, kcal: v.kcal, satiety: v.satiety,
      tastes: v.tastes, situations: v.situations, moods: v.moods, desc: v.desc, image: v.image, visible: !!v.visible };
    const list = id ? doc.draft.map((x) => (x.id === id ? { ...x, ...item } : x)) : [...doc.draft, { id: uid('food'), ...item }];
    await commit('foods', list, id ? '메뉴를 수정했어요' : '메뉴를 추가했어요');
    renderFoods();
  }

  async function saveCombo(v, id) {
    const doc = await loadDoc('combos');
    const item = { title: v.title, emoji: v.emoji, main: v.main, side: v.side, drink: v.drink, situations: v.situations, reason: v.reason };
    const list = id ? doc.draft.map((x) => (x.id === id ? { ...x, ...item } : x)) : [...doc.draft, { id: uid('combo'), ...item }];
    await commit('combos', list, '꿀조합을 저장했어요');
    renderCombos();
  }

  // 입력 변경 (스위치, 텍스트, 선택)
  document.addEventListener('change', async (e) => {
    const t = e.target;
    try {
      if (t.dataset.change === 'toggle') {
        const doc = await loadDoc(t.dataset.key);
        const list = doc.draft.map((x, i) => (i === Number(t.dataset.idx) ? { ...x, visible: t.checked } : x));
        await commit(t.dataset.key, list, t.checked ? '표시로 바꿨어요' : '숨김으로 바꿨어요');
        if (t.dataset.key === 'sections') { /* 미리보기 반영 */ }
        return;
      }
      if (t.dataset.change === 'nav-field') {
        const doc = await loadDoc('nav');
        const list = doc.draft.map((x, i) => (i === Number(t.dataset.idx) ? { ...x, [t.dataset.field]: t.value } : x));
        await commit('nav', list);
        return;
      }
      if (t.dataset.change === 'user-role') {
        await api(`/api/admin/users/${t.dataset.id}`, { method: 'PUT', body: { role: t.value } });
        toast('권한을 바꿨어요.'); return;
      }
      if (t.dataset.change === 'user-active') {
        await api(`/api/admin/users/${t.dataset.id}`, { method: 'PUT', body: { active: t.checked } });
        toast(t.checked ? '사용 상태로 바꿨어요.' : '사용 중지했어요.'); return;
      }
      if (t.dataset.change === 'history-key') {
        S.historyKey = t.value; return renderHistory();
      }
    } catch (err) {
      toast(err.message, true);
      if (S.route === 'nav') renderNav();
      if (S.route === 'users') renderUsers();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.closest && e.target.closest('#theme-form')) updateThemePreview();
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target;
    if (form.dataset.form === 'login') {
      e.preventDefault();
      const v = readForm(form);
      $('#login-error').textContent = '';
      try {
        await api('/api/auth/login', { method: 'POST', body: v });
        await boot();
      } catch (err) { $('#login-error').textContent = err.message; }
      return;
    }
    if (form.dataset.form === 'site') {
      e.preventDefault();
      try {
        await commit('site', readForm(form));
        renderSite();
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (form.id === 'theme-form') {
      e.preventDefault();
      try {
        await commit('theme', themeFromForm(form), '디자인을 임시저장했어요. 미리보기 후 게시하세요.');
        renderTheme();
      } catch (err) { toast(err.message, true); }
    }
  });

  $('#side-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  window.addEventListener('hashchange', go);

  /* ========================= 시작 ========================= */
  function showLogin(message = '') {
    S.me = null;
    $('#app-view').hidden = true;
    $('#login-view').hidden = false;
    $('#login-error').textContent = message;
  }

  async function boot() {
    const me = await fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ user: null }));
    if (!me.user) return showLogin();
    S.me = me.user;
    S.csrf = me.csrf;
    S.roles = me.roles;
    S.opts = {};
    const site = await fetch('/api/site').then((r) => r.json());
    S.opts = { ...site.options, categories: site.categories };
    $('#login-view').hidden = true;
    $('#app-view').hidden = false;
    $('#user-label').textContent = `${S.me.displayName || S.me.username} (${S.me.roleLabel})`;
    buildSideNav();
    if (!location.hash) history.replaceState(null, '', '#dashboard');
    go();
    refreshPending();
  }

  boot();
})();
