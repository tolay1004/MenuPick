'use strict';
/**
 * CMS 콘텐츠 엔진
 * - 문서(doc) 단위 임시저장(draft) → 검수요청(pending) → 게시(published)
 * - 게시할 때마다 이전 게시본을 versions 테이블에 저장 → 버전 복원 가능
 * - 모든 변경은 audit_log 에 기록
 */
const { db, now } = require('./db');
const seed = require('./seed-data');

const DOC_KEYS = ['theme', 'site', 'nav', 'sections', 'foods', 'combos', 'personas'];
const DOC_LABELS = {
  theme: '디자인 (색상·글꼴·모서리)',
  site: '사이트 정보 (이름·로고·푸터)',
  nav: '상단 메뉴 구성',
  sections: '홈페이지 섹션 구성',
  foods: '메뉴 데이터베이스',
  combos: '꿀조합',
  personas: 'AI 말투 (페르소나)',
};
const { SECTION_TYPES, FOOD_CATEGORIES, TASTES, SITUATIONS, MOODS } = require('./options');

const DEFAULTS = {
  theme: seed.THEME,
  site: seed.SITE,
  nav: seed.NAV,
  sections: seed.SECTIONS,
  foods: seed.FOODS,
  combos: seed.COMBOS,
  personas: seed.PERSONAS,
};

class ValidationError extends Error {}

/* ---------- 입력 정제 ---------- */
function cleanString(v, max = 2000) {
  return String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

function cleanDeep(value, depth = 0) {
  if (depth > 6) return null;
  if (typeof value === 'string') return cleanString(value, 5000);
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.slice(0, 500).map((v) => cleanDeep(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 100)) out[cleanString(k, 60)] = cleanDeep(v, depth + 1);
    return out;
  }
  return null;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function validateDoc(key, data) {
  const d = cleanDeep(data);
  const fail = (msg) => { throw new ValidationError(msg); };
  switch (key) {
    case 'theme': {
      if (!d || typeof d !== 'object' || !d.colors) fail('디자인 데이터 형식이 올바르지 않습니다.');
      for (const c of Object.keys(d.colors)) {
        if (!/^#[0-9a-fA-F]{6}$/.test(d.colors[c])) fail(`색상 값이 올바르지 않습니다: ${c}`);
      }
      const fonts = ['Jua', 'Gamja Flower', 'Cute Font', 'Gaegu', 'Black Han Sans', 'Noto Sans KR', 'Nanum Gothic'];
      if (!fonts.includes(d.font && d.font.family)) fail('지원하지 않는 글꼴입니다.');
      d.font.baseSize = Math.min(24, Math.max(12, Number(d.font.baseSize) || 17));
      d.radius = Math.min(40, Math.max(0, Number(d.radius) || 0));
      if (!['thick', 'soft', 'none'].includes(d.shadow)) d.shadow = 'thick';
      return d;
    }
    case 'site': {
      if (!d || !cleanString(d.name)) fail('사이트 이름은 필수입니다.');
      return d;
    }
    case 'nav': {
      if (!Array.isArray(d)) fail('메뉴 데이터는 목록이어야 합니다.');
      return d.map((n) => ({
        id: cleanString(n.id, 80) || makeId('nav'),
        label: cleanString(n.label, 40),
        target: cleanString(n.target, 40),
        visible: n.visible !== false,
      })).filter((n) => n.label);
    }
    case 'sections': {
      if (!Array.isArray(d)) fail('섹션 데이터는 목록이어야 합니다.');
      return d.map((s) => {
        const type = SECTION_TYPES.includes(s.type) ? s.type : 'text';
        return { ...s, id: cleanString(s.id, 80) || makeId('sec'), type, label: cleanString(s.label, 60) || type, visible: s.visible !== false };
      });
    }
    case 'foods': {
      if (!Array.isArray(d)) fail('메뉴 데이터는 목록이어야 합니다.');
      return d.map((f) => {
        if (!cleanString(f.name)) fail('메뉴 이름은 필수입니다.');
        const price = Math.max(0, Math.round(Number(f.price) || 0));
        return {
          id: cleanString(f.id, 80) || makeId('food'),
          name: cleanString(f.name, 60),
          category: FOOD_CATEGORIES.includes(f.category) ? f.category : '기타',
          emoji: cleanString(f.emoji, 8) || '🍽️',
          image: cleanString(f.image, 300),
          price,
          kcal: Math.max(0, Math.round(Number(f.kcal) || 0)),
          satiety: Math.min(5, Math.max(1, Math.round(Number(f.satiety) || 3))),
          tastes: Array.isArray(f.tastes) ? f.tastes.map((t) => cleanString(t, 20)).filter(Boolean) : [],
          situations: Array.isArray(f.situations) ? f.situations.map((t) => cleanString(t, 20)).filter(Boolean) : [],
          moods: Array.isArray(f.moods) ? f.moods.map((t) => cleanString(t, 20)).filter(Boolean) : [],
          desc: cleanString(f.desc, 300),
          visible: f.visible !== false,
        };
      });
    }
    case 'combos': {
      if (!Array.isArray(d)) fail('꿀조합 데이터는 목록이어야 합니다.');
      return d.map((c) => ({
        id: cleanString(c.id, 80) || makeId('combo'),
        title: cleanString(c.title, 60),
        main: cleanString(c.main, 60),
        side: cleanString(c.side, 60),
        drink: cleanString(c.drink, 60),
        emoji: cleanString(c.emoji, 8) || '🍽️',
        situations: Array.isArray(c.situations) ? c.situations.map((t) => cleanString(t, 20)).filter(Boolean) : [],
        reason: cleanString(c.reason, 200),
      })).filter((c) => c.title);
    }
    case 'personas': {
      if (!Array.isArray(d)) fail('말투 데이터는 목록이어야 합니다.');
      return d.map((p) => ({
        id: cleanString(p.id, 80) || makeId('persona'),
        name: cleanString(p.name, 30),
        emoji: cleanString(p.emoji, 8) || '💬',
        opener: cleanString(p.opener, 200),
        closer: cleanString(p.closer, 200),
      })).filter((p) => p.name);
    }
    default:
      throw new ValidationError('알 수 없는 콘텐츠 종류입니다.');
  }
}

/* ---------- 감사 로그 ---------- */
function audit(user, action, target, detail = '') {
  db.prepare('INSERT INTO audit_log (user_id, username, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user ? user.id : null, user ? user.username : 'system', action, target, String(detail).slice(0, 500), now());
}

/* ---------- 문서 처리 ---------- */
function ensureDefaults() {
  const insert = db.prepare('INSERT OR IGNORE INTO cms_docs (doc_key, draft, published, status, updated_at) VALUES (?, ?, ?, ?, ?)');
  for (const key of DOC_KEYS) {
    const json = JSON.stringify(DEFAULTS[key]);
    insert.run(key, json, json, 'published', now());
  }
  const postCount = db.prepare('SELECT COUNT(*) AS c FROM posts').get().c;
  if (postCount === 0) {
    const ins = db.prepare(`INSERT INTO posts (title, body, category, status, pinned, author, created_at, updated_at, published_at)
      VALUES (?, ?, ?, 'published', ?, 'menupickai', ?, ?, ?)`);
    seed.POSTS.forEach((p) => ins.run(p.title, p.body, p.category, p.pinned, now(), now(), now()));
  }
}

function getDocRow(key) {
  if (!DOC_KEYS.includes(key)) return null;
  return db.prepare('SELECT * FROM cms_docs WHERE doc_key = ?').get(key);
}

function formatDoc(row) {
  return {
    key: row.doc_key,
    label: DOC_LABELS[row.doc_key],
    status: row.status,
    draft: JSON.parse(row.draft),
    published: JSON.parse(row.published),
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

function listDocs() {
  return db.prepare('SELECT * FROM cms_docs ORDER BY doc_key').all().map((r) => ({
    key: r.doc_key, label: DOC_LABELS[r.doc_key], status: r.status, updatedAt: r.updated_at, publishedAt: r.published_at,
  }));
}

function getDoc(key) {
  const row = getDocRow(key);
  return row ? formatDoc(row) : null;
}

/** 임시저장 */
function saveDraft(key, data, user) {
  if (!getDocRow(key)) throw new ValidationError('존재하지 않는 콘텐츠입니다.');
  const clean = validateDoc(key, data);
  db.prepare("UPDATE cms_docs SET draft = ?, status = 'draft', updated_at = ?, updated_by = ? WHERE doc_key = ?")
    .run(JSON.stringify(clean), now(), user.id, key);
  audit(user, 'draft.save', key);
  return getDoc(key);
}

/** 검수 요청 (편집자 → 관리자 승인 대기) */
function requestReview(key, user) {
  const row = getDocRow(key);
  if (!row) throw new ValidationError('존재하지 않는 콘텐츠입니다.');
  if (row.status !== 'draft') throw new ValidationError('임시저장된 변경 사항이 없습니다.');
  db.prepare("UPDATE cms_docs SET status = 'pending', updated_at = ?, updated_by = ? WHERE doc_key = ?").run(now(), user.id, key);
  audit(user, 'doc.request', key);
  return getDoc(key);
}

/** 게시 (관리자 승인). 이전 게시본은 버전 이력에 보관 */
function publish(key, user) {
  const row = getDocRow(key);
  if (!row) throw new ValidationError('존재하지 않는 콘텐츠입니다.');
  if (row.status === 'published') throw new ValidationError('이미 게시된 상태입니다.');
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO versions (doc_key, snapshot, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(key, row.published, `게시 전 자동 보관 (${now().slice(0, 16).replace('T', ' ')})`, user.id, now());
    db.prepare(`UPDATE cms_docs SET published = draft, status = 'published', published_at = ?, published_by = ?, updated_at = ?
      WHERE doc_key = ?`).run(now(), user.id, now(), key);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  audit(user, 'doc.publish', key);
  return getDoc(key);
}

/** 반려 (임시저장 상태로 되돌림) */
function reject(key, user, reason = '') {
  const row = getDocRow(key);
  if (!row) throw new ValidationError('존재하지 않는 콘텐츠입니다.');
  db.prepare("UPDATE cms_docs SET status = 'draft', updated_at = ? WHERE doc_key = ?").run(now(), key);
  audit(user, 'doc.reject', key, reason);
  return getDoc(key);
}

/** 버전 이력 */
function listVersions(key) {
  return db.prepare('SELECT id, doc_key, note, created_by, created_at FROM versions WHERE doc_key = ? ORDER BY id DESC LIMIT 50').all(key);
}

/** 이전 버전 복원: 선택한 버전을 임시저장본으로 불러온 뒤 관리자가 게시 */
function restoreVersion(versionId, user) {
  const v = db.prepare('SELECT * FROM versions WHERE id = ?').get(versionId);
  if (!v) throw new ValidationError('버전을 찾을 수 없습니다.');
  db.prepare("UPDATE cms_docs SET draft = ?, status = 'draft', updated_at = ?, updated_by = ? WHERE doc_key = ?")
    .run(v.snapshot, now(), user.id, v.doc_key);
  audit(user, 'version.restore', v.doc_key, `version ${versionId}`);
  return getDoc(v.doc_key);
}

/**
 * 공개 사이트 설정 구성.
 * preview=true 이면 임시저장본(draft)으로 구성 (관리자 미리보기 전용)
 */
function buildSiteConfig(preview = false) {
  const pick = (key) => {
    const row = getDocRow(key);
    return JSON.parse(preview ? row.draft : row.published);
  };
  const sections = pick('sections')
    .filter((s) => s.visible)
    .map((s) => s);
  const nav = pick('nav').filter((n) => n.visible);
  const foods = pick('foods').filter((f) => f.visible !== false);
  return {
    preview,
    theme: pick('theme'),
    site: pick('site'),
    nav,
    sections,
    foods,
    combos: pick('combos'),
    personas: pick('personas'),
    categories: FOOD_CATEGORIES,
    options: { tastes: TASTES, situations: SITUATIONS, moods: MOODS },
  };
}

/* ---------- 이용자 제안 (메뉴 · 꿀조합) ---------- */
const SUBMISSION_TARGET = { menu: 'foods', combo: 'combos' };

function validateSubmission(kind, p) {
  if (!SUBMISSION_TARGET[kind]) throw new ValidationError('제안 종류가 올바르지 않습니다.');
  p = p && typeof p === 'object' ? p : {};
  const pickList = (arr, allowed, label) => {
    const list = Array.isArray(arr) ? [...new Set(arr.map(String).filter((v) => allowed.includes(v)))] : [];
    if (!list.length) throw new ValidationError(`${label}을(를) 하나 이상 골라 주세요.`);
    return list;
  };
  const num = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
  if (kind === 'menu') {
    const name = cleanString(p.name, 40);
    if (!name) throw new ValidationError('메뉴 이름을 입력해 주세요.');
    return {
      name,
      category: FOOD_CATEGORIES.includes(p.category) ? p.category : '기타',
      emoji: cleanString(p.emoji, 8) || '🍽️',
      price: num(p.price, 0, 200000),
      kcal: num(p.kcal, 0, 5000),
      satiety: num(p.satiety || 3, 1, 5),
      tastes: pickList(p.tastes, TASTES, '맛'),
      situations: pickList(p.situations, SITUATIONS, '식사 상황'),
      moods: pickList(p.moods, MOODS, '기분'),
      desc: cleanString(p.desc, 200),
    };
  }
  const title = cleanString(p.title, 40);
  const main = cleanString(p.main, 40);
  if (!title) throw new ValidationError('꿀조합 이름을 입력해 주세요.');
  if (!main) throw new ValidationError('메인 메뉴를 입력해 주세요.');
  return {
    title,
    main,
    side: cleanString(p.side, 40),
    drink: cleanString(p.drink, 40),
    emoji: cleanString(p.emoji, 8) || '🍽️',
    situations: pickList(p.situations, SITUATIONS, '식사 상황'),
    reason: cleanString(p.reason, 200),
  };
}

/** 이용자 제안 접수 (관리자 승인 전까지 공개되지 않음) */
function createSubmission(kind, payload, nickname) {
  const clean = validateSubmission(kind, payload);
  const nick = cleanString(nickname, 20) || '익명';
  const info = db.prepare(`INSERT INTO submissions (kind, payload, nickname, status, created_at) VALUES (?, ?, ?, 'pending', ?)`)
    .run(kind, JSON.stringify(clean), nick, now());
  return Number(info.lastInsertRowid);
}

function listSubmissions(status = 'pending') {
  return db.prepare('SELECT * FROM submissions WHERE status = ? ORDER BY id DESC LIMIT 200').all(status).map((r) => ({
    id: r.id, kind: r.kind, nickname: r.nickname, status: r.status, reason: r.reason,
    payload: JSON.parse(r.payload), createdAt: r.created_at, reviewedAt: r.reviewed_at,
  }));
}

/**
 * 제안 승인: 해당 콘텐츠(메뉴 DB 또는 꿀조합)의 게시본에 항목을 추가하고 바로 게시합니다.
 * 같은 콘텐츠에 검수 대기 중인 임시저장 변경이 있으면 섞이지 않도록 먼저 처리하도록 막습니다.
 */
function approveSubmission(id, user) {
  const row = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!row) throw new ValidationError('제안을 찾을 수 없습니다.');
  if (row.status !== 'pending') throw new ValidationError('이미 처리된 제안입니다.');
  const key = SUBMISSION_TARGET[row.kind];
  const doc = getDoc(key);
  if (doc.status !== 'published') {
    throw new ValidationError(`${DOC_LABELS[key]}에 게시되지 않은 변경이 있어요. 먼저 승인·게시 또는 반려해 주세요.`);
  }
  const data = JSON.parse(row.payload);
  const item = row.kind === 'menu'
    ? { id: makeId('food'), ...data, image: '', visible: true }
    : { id: makeId('combo'), ...data };
  saveDraft(key, [...doc.published, item], user);
  publish(key, user);
  db.prepare("UPDATE submissions SET status = 'approved', reviewed_at = ?, reviewed_by = ? WHERE id = ?").run(now(), user.id, id);
  audit(user, 'submission.approve', key, `제안 #${id}`);
  return { ok: true };
}

function rejectSubmission(id, user, reason = '') {
  const row = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
  if (!row) throw new ValidationError('제안을 찾을 수 없습니다.');
  if (row.status !== 'pending') throw new ValidationError('이미 처리된 제안입니다.');
  db.prepare("UPDATE submissions SET status = 'rejected', reason = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?")
    .run(cleanString(reason, 200), now(), user.id, id);
  audit(user, 'submission.reject', row.kind, `제안 #${id}`);
  return { ok: true };
}

module.exports = {
  DOC_KEYS, DOC_LABELS, SECTION_TYPES, FOOD_CATEGORIES, TASTES, SITUATIONS, MOODS, ValidationError, ensureDefaults, getDoc, listDocs,
  saveDraft, requestReview, publish, reject, listVersions, restoreVersion, buildSiteConfig, audit, cleanString, cleanDeep,
  createSubmission, listSubmissions, approveSubmission, rejectSubmission,
};
