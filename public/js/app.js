/* MenuPick 사용자 사이트 스크립트
 * - /api/site 의 게시본(또는 ?preview=1 이면 임시저장본) 설정으로 화면을 구성합니다.
 * - 섹션 타입(hero, picker, banner, foods, combos, cards, persona, board, text)별 렌더러
 */
(() => {
  'use strict';

  /* ---------- 공통 유틸 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';
  const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
    return data;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /** 가성비 점수: 서버(recommend.js)와 동일한 공식 */
  const valueScore = (f) => Math.max(0, Math.min(100, Math.round(f.satiety * 12 + Math.max(0, (20000 - f.price) / 1000) * 2)));
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

  /* ---------- 상태 ---------- */
  const state = {
    site: null,
    persona: localStorage.getItem('mpk-persona') || 'p1',
    picker: { budget: 'any', category: 'all', taste: [], situation: '', mood: '' },
    foodQuery: '',
    foodCat: 'all',
    foodPage: 1,
    comboSituation: 'all',
    boardCat: 'all',
    cardFoodId: null,
  };
  const BUDGETS = [['low', '1만 원 이하'], ['mid', '1만~2만 원'], ['high', '2만 원 이상'], ['any', '상관없음']];

  /* ---------- 테마 적용 ---------- */
  const FONT_URLS = {
    'Jua': 'Jua',
    'Gaegu': 'Gaegu:wght@400;700',
    'Black Han Sans': 'Black+Han+Sans',
    'Noto Sans KR': 'Noto+Sans+KR:wght@400;700',
    'Nanum Gothic': 'Nanum+Gothic:wght@400;700',
    'Gamja Flower': 'Gamja+Flower',
    'Cute Font': 'Cute+Font',
  };
  function applyTheme(theme, site) {
    const root = document.documentElement.style;
    const c = theme.colors;
    root.setProperty('--c-primary', c.primary);
    root.setProperty('--c-secondary', c.secondary);
    root.setProperty('--c-accent', c.accent);
    root.setProperty('--c-pink', c.pink);
    root.setProperty('--c-bg', c.background);
    root.setProperty('--c-card', c.card);
    root.setProperty('--c-text', c.text);
    root.setProperty('--font-family', `'${theme.font.family}', 'Noto Sans KR', system-ui, sans-serif`);
    root.setProperty('--base-size', `${theme.font.baseSize}px`);
    root.setProperty('--radius', `${theme.radius}px`);
    const shadow = theme.shadow === 'none' ? 'none' : theme.shadow === 'soft' ? '0 8px 22px rgba(0,0,0,.06)' : `5px 5px 0 ${c.text}`;
    root.setProperty('--shadow', shadow);
    root.setProperty('--shadow-sm', theme.shadow === 'none' ? 'none' : theme.shadow === 'soft' ? '0 2px 8px rgba(0,0,0,.05)' : `3px 3px 0 ${c.text}`);
    root.setProperty('--border', theme.shadow === 'soft' ? `1px solid ${c.accent}` : `2px solid ${c.text}`);

    const fam = FONT_URLS[theme.font.family] || 'Noto Sans KR';
    let link = document.getElementById('gfont');
    if (!link) {
      link = document.createElement('link');
      link.id = 'gfont'; link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?family=${fam}&display=swap`;
    document.title = `${site.name} · ${site.tagline || ''}`.trim();
    $('#brand-name').textContent = site.name;
    $('#brand-logo').src = site.logo || '/assets/logo.png';
    $('#site-footer-text').textContent = site.footer || '';
    $('#site-contact').textContent = site.contact ? `문의 ${site.contact}` : '';
  }

  /* ---------- 내비게이션 ---------- */
  function renderNav(nav) {
    $('#site-nav').innerHTML = nav.map((n) => `<a class="nav-link" href="#${esc(n.target)}">${esc(n.label)}</a>`).join('');
  }
  $('#menu-toggle').addEventListener('click', () => {
    const nav = $('#site-nav');
    const open = nav.classList.toggle('open');
    $('#menu-toggle').setAttribute('aria-expanded', String(open));
  });
  $('#site-nav').addEventListener('click', () => {
    $('#site-nav').classList.remove('open');
    $('#menu-toggle').setAttribute('aria-expanded', 'false');
  });

  /* ---------- 섹션 렌더러 ---------- */
  const head = (s) => `
    <header class="sec-head">
      <h2>${esc(s.title)}</h2>
      ${s.subtitle ? `<p>${esc(s.subtitle)}</p>` : ''}
    </header>`;

  const renderers = {
    hero(s) {
      // 투명 누끼 로고를 CRT 게임 화면 안에 띄우고, 주변에 반짝이 스티커 배치
      const screen = s.image ? `<img src="${esc(s.image)}" alt="" />` : `<img src="/assets/logo.png" alt="MenuPick 로고" />`;
      return `
        <section class="sec hero" id="${esc(s.id)}">
          <div class="wrap hero-grid">
            <div class="hero-text">
              <span class="badge">오늘 뭐 먹지? 메뉴 도우미</span>
                            <h1>${esc(s.title)}</h1>
              <p>${esc(s.subtitle)}</p>
              <a class="btn btn-primary btn-lg" href="${esc(s.buttonLink || '#picker')}">${esc(s.buttonText || '시작하기')}</a>
            </div>
            <div class="hero-art" aria-hidden="true">
              <div class="crt">${screen}</div>
            </div>
          </div>
        </section>`;
    },

    picker(s) {
      const p = state.picker;
      const chips = (group, values, labelFn = (v) => v) => values.map((v) => {
        const pressed = group === 'taste' ? p.taste.includes(v) : p[group] === v;
        return `<button type="button" class="chip" data-group="${group}" data-value="${esc(v)}" aria-pressed="${pressed}">${esc(labelFn(v))}</button>`;
      }).join('');
      const opt = state.site.options;
      const persona = state.site.personas.find((x) => x.id === state.persona) || state.site.personas[0];
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="card picker-card win">
              <div class="win-bar"><span>🎮 메뉴 고르기</span><span class="win-btns"><span>_</span><span>□</span><span>✕</span></span></div>
              <div class="win-body">
              <div class="picker-grid">
                <div class="picker-group">
                  <h3>💰 예산</h3>
                  <div class="chip-group">${chips('budget', BUDGETS.map((b) => b[0]), (v) => BUDGETS.find((b) => b[0] === v)[1])}</div>
                </div>
                <div class="picker-group">
                  <h3>🍽️ 카테고리</h3>
                  <div class="chip-group">${chips('category', ['all', ...state.site.categories], (v) => (v === 'all' ? '전체' : v))}</div>
                </div>
                <div class="picker-group full">
                  <h3>👅 맛 <small>(여러 개 선택 가능)</small></h3>
                  <div class="chip-group">${chips('taste', opt.tastes)}</div>
                </div>
                <div class="picker-group">
                  <h3>👥 식사 상황 <small>(하나만)</small></h3>
                  <div class="chip-group">${chips('situation', opt.situations)}</div>
                </div>
                <div class="picker-group">
                  <h3>🙂 지금 기분 <small>(하나만)</small></h3>
                  <div class="chip-group">${chips('mood', opt.moods)}</div>
                </div>
              </div>
              <div class="picker-actions">
                <button class="btn btn-primary btn-lg" id="btn-recommend" type="button">🎯 TOP3 추천받기</button>
                <button class="btn btn-sm" id="btn-reset" type="button">↺ 초기화</button>
                <a class="btn btn-sm persona-pill" href="#persona">${persona ? `${esc(persona.emoji)} ${esc(persona.name)}` : ''} 말투 변경</a>
              </div>
              </div>
            </div>
            <div class="result-area" id="picker-result" aria-live="polite">
              <div class="empty-state card">조건을 고르고 <b>TOP3 추천받기</b>를 눌러 보세요!</div>
            </div>
          </div>
        </section>`;
    },

    banner(s) {
      const visual = s.image ? `<img class="b-img" src="${esc(s.image)}" alt="" />` : `<div class="b-emoji" aria-hidden="true">🍱</div>`;
      return `
        <section class="sec banner" id="${esc(s.id)}">
          <div class="wrap">
            <div class="banner-box">
              ${visual}
              <div><h2>${esc(s.title)}</h2><p>${esc(s.subtitle)}</p></div>
              ${s.buttonText ? `<a class="btn btn-primary" href="${esc(s.buttonLink || '#')}">${esc(s.buttonText)}</a>` : ''}
            </div>
          </div>
        </section>`;
    },

    foods(s) {
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="toolbar">
              <button class="btn btn-sm" type="button" data-suggest="menu">＋ 메뉴 제안하기</button>
              <input class="input search" id="food-q" type="search" placeholder="메뉴 이름 검색 (예: 김치, 파스타)" value="${esc(state.foodQuery)}" aria-label="메뉴 검색" />
            </div>
            <div class="chip-group" style="margin-bottom:20px">
              ${['all', ...state.site.categories].map((c) => `<button type="button" class="chip" data-group="foodCat" data-value="${c}" aria-pressed="${state.foodCat === c}">${c === 'all' ? '전체' : c}</button>`).join('')}
            </div>
            <div class="food-grid" id="food-grid"></div>
            <ul class="pager" id="food-pager" aria-label="메뉴 페이지"></ul>
          </div>
        </section>`;
    },

    combos(s) {
      const opts = ['all', ...state.site.options.situations];
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="toolbar">
              <label for="combo-sit"><b>상황별 보기</b></label>
              <button class="btn btn-sm" type="button" data-suggest="combo">＋ 꿀조합 제안하기</button>
              <select class="select" id="combo-sit" style="max-width:240px">
                ${opts.map((o) => `<option value="${esc(o)}" ${state.comboSituation === o ? 'selected' : ''}>${o === 'all' ? '전체' : esc(o)}</option>`).join('')}
              </select>
            </div>
            <div class="combo-grid">
              ${state.site.combos.filter((c) => state.comboSituation === 'all' || c.situations.includes(state.comboSituation)).map((c) => `
                <article class="card combo-card">
                  <div style="font-size:40px">${esc(c.emoji)}</div>
                  <h3>${esc(c.title)}</h3>
                  <div class="slot"><span class="slot-icon">🍚</span><div><small>메인</small>${esc(c.main)}</div></div>
                  <div class="slot-plus">＋</div>
                  <div class="slot"><span class="slot-icon">🥗</span><div><small>사이드</small>${esc(c.side)}</div></div>
                  <div class="slot-plus">＋</div>
                  <div class="slot"><span class="slot-icon">🥤</span><div><small>음료</small>${esc(c.drink)}</div></div>
                  <p style="margin:6px 0 0">💡 ${esc(c.reason)}</p>
                  <div>${c.situations.map((x) => `<span class="tag tag-blue">${esc(x)}</span>`).join('')}</div>
                </article>`).join('') || '<div class="empty-state card">해당 상황의 꿀조합이 아직 없어요.</div>'}
            </div>
          </div>
        </section>`;
    },

    cards(s) {
      const foods = state.site.foods;
      if (!state.cardFoodId && foods.length) state.cardFoodId = foods[0].id;
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="card card-maker">
              <div>
                <div class="field">
                  <label for="card-food">메뉴 선택</label>
                  <select class="select" id="card-food">
                    ${foods.map((f) => `<option value="${esc(f.id)}" ${f.id === state.cardFoodId ? 'selected' : ''}>${esc(f.emoji)} ${esc(f.name)}</option>`).join('')}
                  </select>
                </div>
                <ul class="info-list" id="card-info"></ul>
                <div class="modal-actions" style="justify-content:flex-start">
                  <button class="btn btn-primary" id="btn-card-download" type="button">⬇ PNG로 저장</button>
                </div>
                <p class="formula">가성비 점수 = 포만감(1~5)×12 + (20,000원 − 가격)÷1,000×2 (0~100점, 높을수록 좋아요). 열량과 가격은 예시값입니다.</p>
              </div>
              <div><canvas id="card-canvas" width="800" height="1000" aria-label="메뉴 카드 미리보기"></canvas></div>
            </div>
          </div>
        </section>`;
    },

    persona(s) {
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="persona-grid" role="radiogroup" aria-label="AI 말투 선택">
              ${state.site.personas.map((p) => `
                <label class="persona-option">
                  <input type="radio" name="persona" value="${esc(p.id)}" ${p.id === state.persona ? 'checked' : ''} />
                  <div class="card">
                    <div class="emoji-big">${esc(p.emoji)}</div>
                    <h3 style="margin:6px 0">${esc(p.name)}</h3>
                    <p style="margin:0;font-size:.92rem">${esc(p.opener)}</p>
                  </div>
                </label>`).join('')}
            </div>
            <div class="persona-sample" id="persona-sample"></div>
          </div>
        </section>`;
    },

    board(s) {
      return `
        <section class="sec" id="${esc(s.id)}">
          <div class="wrap">
            ${head(s)}
            <div class="board-layout">
              <div>
                <div class="chip-group" style="margin-bottom:16px" id="board-tabs"></div>
                <ul class="post-list" id="post-list"><li class="empty-state">불러오는 중…</li></ul>
              </div>
              <form class="card suggest-form" id="suggest-form" novalidate>
                <h3 style="margin-top:0">🍴 메뉴 제안하기</h3>
                <div class="field"><label for="sg-name">메뉴 이름 *</label><input class="input" id="sg-name" maxlength="60" required placeholder="예: 닭갈비" /></div>
                <div class="field"><label for="sg-reason">추천 이유</label><textarea class="textarea" id="sg-reason" maxlength="300" placeholder="어떤 상황에 어울리는지 알려 주세요"></textarea></div>
                <div class="field"><label for="sg-nick">닉네임</label><input class="input" id="sg-nick" maxlength="20" placeholder="비워두면 익명" /></div>
                <button class="btn btn-primary" type="submit" style="width:100%">제안 보내기</button>
                <p class="formula">제안은 관리자 검수 후 공개됩니다.</p>
              </form>
            </div>
          </div>
        </section>`;
    },

    text(s) {
      return `
        <section class="sec text-section" id="${esc(s.id)}">
          <div class="wrap">
            ${s.title ? `<header class="sec-head"><h2>${esc(s.title)}</h2></header>` : ''}
            <div class="card"><p>${esc(s.text || s.subtitle || '')}</p></div>
          </div>
        </section>`;
    },
  };

  function renderSections(sections) {
    const app = $('#app');
    app.innerHTML = sections.map((s) => (renderers[s.type] ? renderers[s.type](s) : renderers.text(s))).join('')
      || '<div class="empty-state card" style="margin:40px auto;max-width:600px">표시할 섹션이 없습니다. 관리자 페이지에서 섹션을 게시해 주세요.</div>';
    afterRender(sections);
  }

  /* ---------- 렌더 후 처리 ---------- */
  function afterRender(sections) {
    const types = sections.map((s) => s.type);
    if (types.includes('foods')) renderFoodGrid();
    if (types.includes('persona')) renderPersonaSample();
    if (types.includes('board')) { renderBoardTabs(); loadPosts(); }
    if (types.includes('cards')) updateCardView();
  }

  function filteredFoods() {
    const q = state.foodQuery.trim().toLowerCase();
    return state.site.foods.filter((f) => (state.foodCat === 'all' || f.category === state.foodCat)
      && (!q || f.name.toLowerCase().includes(q) || f.tastes.some((t) => t.includes(q)) || f.desc.toLowerCase().includes(q)));
  }

  function foodCardHtml(f) {
    const v = valueScore(f);
    return `
      <article class="card food-tile">
        <div class="tile-emoji"><span class="emoji">${esc(f.emoji)}</span></div>
        <div class="food-body">
        <span class="tag">${esc(f.category)}</span>
        <h3>${esc(f.name)}</h3>
        <p>${esc(f.desc)}</p>
        <div>${f.tastes.map((t) => `<span class="tag tag-pink">${esc(t)}</span>`).join('')}</div>
        <div class="stats"><b>${won(f.price)}</b><span>${f.kcal} kcal</span></div><div class="stars" title="포만감">${stars(f.satiety)}</div>
        <div>
          <div class="bar-label"><span>가성비</span><span>${v}점</span></div>
          <div class="bar"><span style="width:${v}%"></span></div>
        </div>
        <div class="card-actions"><button class="btn btn-sm" type="button" data-open-card="${esc(f.id)}">🖼 카드 만들기</button></div>
        </div>
      </article>`;
  }

  function renderFoodGrid() {
    const grid = $('#food-grid');
    if (!grid) return;
    const list = filteredFoods();
    const PAGE = 9;
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (state.foodPage > pages) state.foodPage = pages;
    const start = (state.foodPage - 1) * PAGE;
    grid.innerHTML = list.slice(start, start + PAGE).map(foodCardHtml).join('') || '<div class="empty-state card" style="grid-column:1/-1">검색 결과가 없어요. 다른 이름이나 카테고리를 선택해 보세요.</div>';
    const pager = $('#food-pager');
    if (pager) {
      pager.innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<li><button type="button" class="page-btn" data-food-page="${i + 1}"${i + 1 === state.foodPage ? ' aria-current="page"' : ''}>${i + 1}</button></li>`).join('') : '';
    }
  }

  /* ---------- 추천 ---------- */
  async function recommend() {
    const box = $('#picker-result');
    box.innerHTML = '<div class="empty-state card"><div class="spinner" style="width:40px;height:40px;border-width:5px"></div>분석 중이에요…</div>';
    try {
      const r = await api('/api/recommend', { method: 'POST', body: { ...state.picker, persona: state.persona } });
      if (!r.top.length) {
        box.innerHTML = `<div class="empty-state card">${esc(r.summary)}</div>`;
        return;
      }
      const rankName = ['1위', '2위', '3위'];
      box.innerHTML = `
        <div class="summary-bubble">${esc(r.persona.emoji)} <b>${esc(r.persona.name)}</b>: ${esc(r.summary)}
          ${r.relaxed ? '<br><small>※ 조건에 맞는 메뉴가 적어 일부 조건을 넓혀 추천했어요.</small>' : ''}
        </div>
        <div class="podium">
          ${r.top.map((t) => `
            <article class="card rank-card rank-${t.rank}">
              <span class="ribbon">${rankName[t.rank - 1]}</span>
              <div class="emoji-big">${esc(t.emoji)}</div>
              <h3>${esc(t.name)}</h3>
              <div class="meta"><span class="tag">${esc(t.category)}</span> <span class="tag tag-blue">${won(t.price)}</span></div>
              <div class="stat-bars">
                <div><div class="bar-label"><span>가성비</span><span>${t.value}점</span></div><div class="bar"><span style="width:${t.value}%"></span></div></div>
                <div><div class="bar-label"><span>열량</span><span>${t.kcal} kcal</span></div><div class="bar"><span style="width:${Math.min(100, Math.round(t.kcal / 12))}%"></span></div></div>
              </div>
              <b>추천 이유</b>
              <ul>${t.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
              <div class="card-actions">
                <button class="btn btn-sm btn-primary" type="button" data-open-card="${esc(t.id)}">🖼 카드 만들기</button>
                <a class="btn btn-sm" href="#combos">🍯 꿀조합</a>
              </div>
            </article>`).join('')}
        </div>
        <p class="formula" style="text-align:center">분석 방식: ${esc(r.method)} · 후보 ${r.candidates}개 중 상위 3개</p>`;
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      box.innerHTML = `<div class="empty-state card">추천을 불러오지 못했어요: ${esc(e.message)}</div>`;
    }
  }

  /* ---------- 카드 생성 (Canvas → PNG) ---------- */
  function wrapText(ctx, text, x, y, maxW, lineH) {
    const words = String(text).split('');
    let line = '';
    let yy = y;
    for (const ch of words) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = ch;
        yy += lineH;
      } else line = test;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  const logoImg = new Image();
  logoImg.src = '/assets/logo.png';

  /* 글자가 칸을 넘지 않도록: 폭에 맞춰 글꼴 크기를 줄이고, 그래도 넘치면 말줄임표 */
  function fitText(ctx, text, maxW, startPx, minPx, family, weight = '700') {
    let px = startPx;
    for (;;) {
      ctx.font = `${weight} ${px}px "${family}", sans-serif`;
      if (ctx.measureText(text).width <= maxW || px <= minPx) break;
      px -= 2;
    }
    let out = text;
    while (ctx.measureText(out).width > maxW && out.length > 1) out = out.slice(0, -1);
    return out === text ? text : out.slice(0, -1) + '…';
  }

  async function drawCard(canvas, food) {
    const ctx = canvas.getContext('2d');
    const theme = state.site.theme;
    const c = theme.colors;
    const fam = theme.font.family;
    try { await document.fonts.load(`40px "${fam}"`); } catch { /* 폰트 로딩 실패 시 기본 글꼴 사용 */ }
    const W = canvas.width; const H = canvas.height;
    const pad = 64, inner = W - pad * 2;
    ctx.clearRect(0, 0, W, H);

    // 바탕 + 카드 테두리 (상자 없는 깔끔한 레이아웃)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.roundRect(pad / 2, pad / 2, W - pad, H - pad, 36);
    ctx.fillStyle = c.card; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = c.accent; ctx.stroke();

    // 상단: 로고 + 사이트 이름
    if (logoImg.complete && logoImg.naturalWidth) ctx.drawImage(logoImg, pad, pad, 60, 60);
    ctx.textAlign = 'left'; ctx.fillStyle = c.text;
    ctx.font = `700 30px "${fam}", sans-serif`;
    ctx.fillText(state.site.site.name, pad + 76, pad + 40);
    ctx.font = `400 20px "${fam}", sans-serif`; ctx.fillStyle = '#6B6B66';
    ctx.fillText('오늘 뭐 먹지? 메뉴 카드', pad + 76, pad + 66);

    // 이모지 (상자 없이)
    ctx.textAlign = 'center'; ctx.font = '170px sans-serif'; ctx.fillStyle = c.text;
    ctx.fillText(food.emoji, W / 2, 360);

    // 메뉴 이름 (길면 글꼴을 줄여 한 줄에 맞춤)
    ctx.fillStyle = c.text;
    const name = fitText(ctx, food.name, inner, 68, 40, fam, '800');
    ctx.font = `800 ${parseInt(ctx.font.match(/(\d+)px/)[1], 10)}px "${fam}", sans-serif`;
    ctx.fillText(name, W / 2, 470);

    // 분류 · 맛 태그
    const tags = [food.category, ...food.tastes].join(' · ');
    ctx.fillStyle = '#6B6B66';
    const tagLine = fitText(ctx, tags, inner, 26, 18, fam, '400');
    ctx.font = `400 ${parseInt(ctx.font.match(/(\d+)px/)[1], 10)}px "${fam}", sans-serif`;
    ctx.fillText(tagLine, W / 2, 514);

    // 수치 4칸 (가격 · 열량 · 포만감 · 가성비)
    const v = valueScore(food);
    const cells = [['가격', won(food.price)], ['열량', `${food.kcal}kcal`], ['포만감', `${food.satiety}/5`], ['가성비', `${v}점`]];
    const gap = 14, cw = (inner - gap * 3) / 4, top = 560, ch = 124;
    cells.forEach(([label, val], i) => {
      const cx = pad + i * (cw + gap);
      ctx.beginPath(); ctx.roundRect(cx, top, cw, ch, 16);
      ctx.fillStyle = i === 3 ? c.secondary : c.pink; ctx.fill();
      ctx.fillStyle = c.text; ctx.textAlign = 'center';
      ctx.font = `400 22px "${fam}", sans-serif`; ctx.fillText(label, cx + cw / 2, top + 42);
      const valFit = fitText(ctx, val, cw - 16, 30, 18, fam, '700');
      ctx.font = `700 ${parseInt(ctx.font.match(/(\d+)px/)[1], 10)}px "${fam}", sans-serif`;
      ctx.fillText(valFit, cx + cw / 2, top + 92);
    });

    // 가성비 막대
    ctx.textAlign = 'left'; ctx.fillStyle = c.text;
    ctx.font = `400 24px "${fam}", sans-serif`; ctx.fillText('가성비', pad, 752);
    ctx.textAlign = 'right'; ctx.font = `700 24px "${fam}", sans-serif`; ctx.fillText(`${v}점`, W - pad, 752);
    ctx.beginPath(); ctx.roundRect(pad, 772, inner, 14, 7); ctx.fillStyle = c.pink; ctx.fill();
    ctx.beginPath(); ctx.roundRect(pad, 772, Math.max(14, inner * v / 100), 14, 7); ctx.fillStyle = c.primary; ctx.fill();

    // 한 줄 설명 (두 줄까지 줄바꿈)
    ctx.textAlign = 'center'; ctx.fillStyle = c.text;
    if (food.desc) wrapText(ctx, food.desc, W / 2, 845, inner, 34);

    // 말투 한 줄
    const persona = state.site.personas.find((p) => p.id === state.persona) || state.site.personas[0];
    ctx.fillStyle = '#6B6B66'; ctx.font = `400 24px "${fam}", sans-serif`;
    if (persona) wrapText(ctx, `${persona.emoji} ${persona.closer || ''}`, W / 2, 920, inner, 32);

    // 하단 안내
    ctx.font = `400 18px "${fam}", sans-serif`; ctx.fillStyle = '#8A8A84';
    ctx.fillText(`${new Date().toISOString().slice(0, 10)} · 참고용 예시값 · ${location.host}`, W / 2, H - 50);
  }

  function updateCardView() {
    const canvas = $('#card-canvas');
    if (!canvas) return;
    const food = state.site.foods.find((f) => f.id === state.cardFoodId);
    if (!food) return;
    const v = valueScore(food);
    $('#card-info').innerHTML = `
      <li><b>가격</b> ${won(food.price)}</li>
      <li><b>열량</b> 약 ${food.kcal} kcal</li>
      <li><b>포만감</b> <span class="stars">${stars(food.satiety)}</span></li>
      <li><b>가성비 점수</b> ${v}점 / 100점</li>
      <li><b>설명</b> ${esc(food.desc)}</li>`;
    drawCard(canvas, food);
  }

  function openCardModal(foodId) {
    const food = state.site.foods.find((f) => f.id === foodId);
    if (!food) return;
    const dlg = $('#modal');
    $('#modal-content').innerHTML = `
      <h3 id="modal-title">${esc(food.emoji)} ${esc(food.name)} 카드</h3>
      <canvas class="card-preview" id="modal-canvas" width="800" height="1000"></canvas>
      <div class="modal-actions">
        <button class="btn btn-primary" type="button" data-download-card="${esc(food.id)}">⬇ PNG 저장</button>
        <button class="btn" type="button" data-close>닫기</button>
      </div>`;
    dlg.showModal();
    drawCard($('#modal-canvas'), food);
  }

  function downloadCard(canvas, name) {
    canvas.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `MenuPick-${name}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('카드를 저장했어요!');
    }, 'image/png');
  }

  /* ---------- AI 말투 ---------- */
  function renderPersonaSample() {
    const el = $('#persona-sample');
    if (!el) return;
    const p = state.site.personas.find((x) => x.id === state.persona) || state.site.personas[0];
    if (!p) return;
    el.innerHTML = `<div class="bubble">${esc(p.emoji)} <b>${esc(p.name)}</b><br>${esc(p.opener)} <br>${esc(p.closer)}</div>`;
  }

  /* ---------- 게시판 ---------- */
  let boardCats = [];
  function renderBoardTabs() {
    const el = $('#board-tabs');
    if (!el) return;
    el.innerHTML = ['all', ...boardCats].map((c) => `<button type="button" class="chip" data-group="boardCat" data-value="${esc(c)}" aria-pressed="${state.boardCat === c}">${c === 'all' ? '전체' : esc(c)}</button>`).join('');
  }

  async function loadPosts() {
    const list = $('#post-list');
    if (!list) return;
    try {
      const data = await api(`/api/posts?category=${encodeURIComponent(state.boardCat)}`);
      boardCats = data.categories || [];
      renderBoardTabs();
      list.innerHTML = data.items.map((p) => `
        <li class="post-item" data-post="${p.id}" tabindex="0">
          <div class="m">${p.pinned ? '<span class="pin">📌 고정</span>' : ''}<span class="tag">${esc(p.category)}</span> ${esc((p.publishedAt || p.createdAt || '').slice(0, 10))}</div>
          <div class="t">${esc(p.title)}</div>
        </li>`).join('') || '<li class="empty-state card">등록된 글이 없어요.</li>';
    } catch (e) {
      list.innerHTML = `<li class="empty-state card">${esc(e.message)}</li>`;
    }
  }

  async function openPost(id) {
    try {
      const p = await api(`/api/posts/${encodeURIComponent(id)}`);
      $('#modal-content').innerHTML = `
        <h3 id="modal-title">${esc(p.title)}</h3>
        <p class="formula">${esc(p.category)} · ${esc((p.publishedAt || '').slice(0, 10))} · ${esc(p.author)}</p>
        <p style="white-space:pre-line">${esc(p.body)}</p>
        <div class="modal-actions"><button class="btn" type="button" data-close>닫기</button></div>`;
      $('#modal').showModal();
    } catch (e) { toast(e.message); }
  }

  /* ---------- 이용자 제안 (메뉴 · 꿀조합) ---------- */
  const chipInputs = (name, values) => values.map((v) => `<label class="chip"><input type="checkbox" name="${name}" value="${esc(v)}" hidden>${esc(v)}</label>`).join('');
  const field = (label, input) => `<div class="field"><span class="legend">${label}</span>${input}</div>`;

  function openSuggestModal(kind) {
    const o = state.site.options;
    const menuFields = [
      field('메뉴 이름 *', `<input class="input" name="name" maxlength="40" required placeholder="예: 육회비빔밥">`),
      field('카테고리', `<select class="select" name="category">${state.site.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>`),
      field('이모지 (선택)', `<input class="input" name="emoji" maxlength="8" placeholder="🍚">`),
      field('가격 (원, 예시)', `<input class="input" name="price" type="number" min="0" max="200000" value="9000">`),
      field('열량 kcal (예시)', `<input class="input" name="kcal" type="number" min="0" max="5000" value="500">`),
      field('포만감 1~5', `<select class="select" name="satiety"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select>`),
      field('맛 (1개 이상)', `<div class="chip-group">${chipInputs('tastes', o.tastes)}</div>`),
      field('식사 상황 (1개 이상)', `<div class="chip-group">${chipInputs('situations', o.situations)}</div>`),
      field('기분 (1개 이상)', `<div class="chip-group">${chipInputs('moods', o.moods)}</div>`),
      field('한 줄 설명', `<input class="input" name="desc" maxlength="200" placeholder="어떤 메뉴인지 짧게">`),
    ].join('');
    const comboFields = [
      field('꿀조합 이름 *', `<input class="input" name="title" maxlength="40" required placeholder="예: 김밥 + 라면 세트">`),
      field('메인 메뉴 *', `<input class="input" name="main" maxlength="40" required>`),
      field('사이드 (선택)', `<input class="input" name="side" maxlength="40">`),
      field('음료 (선택)', `<input class="input" name="drink" maxlength="40">`),
      field('이모지 (선택)', `<input class="input" name="emoji" maxlength="8" placeholder="🍜">`),
      field('식사 상황 (1개 이상)', `<div class="chip-group">${chipInputs('situations', o.situations)}</div>`),
      field('추천 이유', `<input class="input" name="reason" maxlength="200">`),
    ].join('');
    const isMenu = kind === 'menu';
    $('#modal-content').innerHTML = `
      <h3 id="modal-title">${isMenu ? '메뉴 제안하기' : '꿀조합 제안하기'}</h3>
      <p class="formula">제출한 내용은 관리자 승인 후 공개됩니다. 가격과 열량은 참고용 예시값이에요.</p>
      <form id="sug-form" autocomplete="off">
        ${isMenu ? menuFields : comboFields}
        <div class="field"><span class="legend">닉네임 (선택)</span><input class="input" name="nickname" maxlength="20" placeholder="익명"></div>
      </form>
      <div class="modal-actions">
        <button class="btn" type="button" data-close>취소</button>
        <button class="btn btn-primary" type="button" data-submit-suggest="${isMenu ? 'menu' : 'combo'}">제출하기</button>
      </div>`;
    $('#modal').showModal();
  }

  async function submitSuggest(kind) {
    const form = $('#sug-form');
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const listKeys = kind === 'menu' ? ['tastes', 'situations', 'moods'] : ['situations'];
    const payload = {};
    for (const [k] of fd) if (!listKeys.includes(k)) payload[k] = fd.get(k);
    for (const k of listKeys) payload[k] = fd.getAll(k);
    try {
      const r = await api('/api/submissions', { method: 'POST', body: { kind, nickname: fd.get('nickname') || '', payload } });
      $('#modal').close();
      toast(r.message);
    } catch (e) { toast(e.message); }
  }

  /* ---------- 이벤트 위임 ---------- */
  document.addEventListener('click', async (e) => {
    const suggestBtn = e.target.closest('[data-suggest]');
    if (suggestBtn) return openSuggestModal(suggestBtn.dataset.suggest);
    const submitBtn = e.target.closest('[data-submit-suggest]');
    if (submitBtn) return submitSuggest(submitBtn.dataset.submitSuggest);
    const pageBtn = e.target.closest('[data-food-page]');
    if (pageBtn) {
      state.foodPage = Number(pageBtn.dataset.foodPage);
      renderFoodGrid();
      $('#food-grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const t = e.target;
    const chip = t.closest('.chip');
    if (chip) {
      const group = chip.dataset.group;
      const value = chip.dataset.value;
      const p = state.picker;
      if (group === 'taste') {
        p.taste = p.taste.includes(value) ? p.taste.filter((x) => x !== value) : [...p.taste, value];
        chip.setAttribute('aria-pressed', String(p.taste.includes(value)));
      } else if (group === 'budget' || group === 'category') {
        p[group] = value;
        chip.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      } else if (group === 'situation' || group === 'mood') {
        p[group] = p[group] === value ? '' : value; // 한 번 더 누르면 해제
        chip.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.value === p[group])));
      } else if (group === 'foodCat') {
        state.foodCat = value;
        state.foodPage = 1;
        chip.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
        renderFoodGrid();
      } else if (group === 'boardCat') {
        state.boardCat = value;
        loadPosts();
      }
      return;
    }
    if (t.closest('#btn-recommend')) return recommend();
    if (t.closest('#btn-reset')) {
      state.picker = { budget: 'any', category: 'all', taste: [], situation: '', mood: '' };
      document.querySelectorAll('#picker .chip, .picker-card .chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      rerenderSection('picker');
      return;
    }
    const open = t.closest('[data-open-card]');
    if (open) return openCardModal(open.dataset.openCard);
    const dl = t.closest('[data-download-card]');
    if (dl) {
      const food = state.site.foods.find((f) => f.id === dl.dataset.downloadCard);
      return downloadCard($('#modal-canvas'), food ? food.name : 'menu');
    }
    if (t.closest('#btn-card-download')) {
      const food = state.site.foods.find((f) => f.id === state.cardFoodId);
      return downloadCard($('#card-canvas'), food ? food.name : 'menu');
    }
    if (t.closest('[data-close]')) return $('#modal').close();
    const post = t.closest('[data-post]');
    if (post) return openPost(post.dataset.post);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-post]')) openPost(e.target.dataset.post);
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'food-q') { state.foodQuery = e.target.value; state.foodPage = 1; renderFoodGrid(); }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'card-food') { state.cardFoodId = t.value; updateCardView(); }
    if (t.id === 'combo-sit') { state.comboSituation = t.value; rerenderSection('combos'); }
    if (t.name === 'persona') {
      state.persona = t.value;
      localStorage.setItem('mpk-persona', state.persona);
      renderPersonaSample();
      updateCardView();
      toast(`말투가 '${state.site.personas.find((p) => p.id === t.value).name}'(으)로 바뀌었어요`);
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'suggest-form') return;
    e.preventDefault();
    const name = $('#sg-name').value.trim();
    if (!name) { toast('메뉴 이름을 입력해 주세요'); $('#sg-name').focus(); return; }
    try {
      const r = await api('/api/suggestions', {
        method: 'POST',
        body: { name, reason: $('#sg-reason').value, nickname: $('#sg-nick').value },
      });
      e.target.reset();
      toast(r.message);
    } catch (err) { toast(err.message); }
  });

  function rerenderSection(id) {
    const sec = document.getElementById(id);
    if (!sec) return;
    const s = state.site.sections.find((x) => x.id === id);
    if (!s) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderers[s.type](s);
    sec.replaceWith(tmp.firstElementChild);
    afterRender([s]);
  }

  /* ---------- 초기화 ---------- */
  async function init() {
    try {
      const site = await api(`/api/site${PREVIEW ? '?preview=1' : ''}`);
      state.site = site;
      if (!state.site.personas.find((p) => p.id === state.persona)) state.persona = state.site.personas[0].id;
      applyTheme(site.theme, site.site);
      renderNav(site.nav);
      if (site.preview) $('#preview-bar').hidden = false;
      renderSections(site.sections);
      // 섹션 ID 가 존재하지 않는 내비게이션 링크 대비
      if (location.hash) {
        const el = document.getElementById(location.hash.slice(1));
        if (el) setTimeout(() => el.scrollIntoView(), 50);
      }
    } catch (e) {
      $('#app').innerHTML = `<div class="empty-state card" style="margin:60px auto;max-width:560px">사이트를 불러오지 못했어요.<br><small>${esc(e.message)}</small></div>`;
    }
  }

  logoImg.onload = () => { if (state.site && $('#card-canvas')) updateCardView(); };
  init();
})();
