'use strict';
/**
 * REST API 라우트
 *  - 공개 API: /api/site, /api/posts, /api/suggestions, /api/recommend
 *  - 인증 API: /api/auth/*
 *  - 관리자 API: /api/admin/* (역할 기반 권한 + CSRF 토큰 검사)
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, now, UPLOAD_DIR } = require('./db');
const auth = require('./auth');
const cms = require('./cms');
const { recommend, valueScore } = require('./recommend');
const backup = require('./backup');

const MAX_JSON_BODY = 1 * 1024 * 1024;
const MAX_UPLOAD_BODY = 6 * 1024 * 1024;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const { POST_CATEGORIES } = require('./options');

/* ---------- 간단한 라우터 ---------- */
const routes = [];
function route(method, pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, opts });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('요청 데이터가 너무 큽니다.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function parseJson(req, limit = MAX_JSON_BODY) {
  const raw = await readBody(req, limit);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('JSON 형식이 올바르지 않습니다.'), { status: 400 });
  }
}

function clientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function mapPost(r, includeBody = true) {
  return {
    id: r.id,
    title: r.title,
    ...(includeBody ? { body: r.body } : {}),
    category: r.category,
    image: r.image,
    status: r.status,
    pinned: !!r.pinned,
    author: r.author,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    publishedAt: r.published_at,
  };
}

function validatePost(b) {
  const title = cms.cleanString(b.title, 120);
  if (!title) throw Object.assign(new Error('제목은 필수입니다.'), { status: 400 });
  const category = POST_CATEGORIES.includes(b.category) ? b.category : '공지';
  return {
    title,
    body: cms.cleanString(b.body, 5000),
    category,
    image: cms.cleanString(b.image, 300),
    pinned: b.pinned ? 1 : 0,
  };
}

/* =========================== 공개 API =========================== */

route('GET', '/api/site', async ({ req, res, query }) => {
  let preview = false;
  if (query.get('preview') === '1') {
    const session = auth.currentSession(req);
    preview = !!session && auth.can(session.user, 'read');
  }
  auth.sendJson(res, 200, cms.buildSiteConfig(preview));
});

route('GET', '/api/posts', async ({ res, query }) => {
  const category = query.get('category');
  const rows = db.prepare(`SELECT * FROM posts WHERE status = 'published' ${category && category !== 'all' ? 'AND category = ?' : ''}
    ORDER BY pinned DESC, published_at DESC, id DESC LIMIT 100`)
    .all(...(category && category !== 'all' ? [category] : []));
  auth.sendJson(res, 200, { items: rows.map((r) => mapPost(r)), categories: POST_CATEGORIES });
});

route('GET', '/api/posts/:id', async ({ res, params }) => {
  const row = db.prepare("SELECT * FROM posts WHERE id = ? AND status = 'published'").get(Number(params.id));
  if (!row) return auth.sendJson(res, 404, { error: '게시글을 찾을 수 없습니다.' });
  auth.sendJson(res, 200, mapPost(row));
});

route('POST', '/api/suggestions', async ({ req, res }) => {
  const bucket = `suggest:${clientIp(req)}`;
  const limit = auth.rateCheck(bucket, 5, 3600 * 1000);
  if (!limit.ok) return auth.sendJson(res, 429, { error: '잠시 후 다시 제안해 주세요.' });
  const b = await parseJson(req);
  const name = cms.cleanString(b.name, 60);
  const reason = cms.cleanString(b.reason, 300);
  const nickname = cms.cleanString(b.nickname, 20) || '익명';
  if (!name) return auth.sendJson(res, 400, { error: '메뉴 이름을 입력해 주세요.' });
  auth.rateHit(bucket, 3600 * 1000);
  const body = `제안 메뉴: ${name}\n추천 이유: ${reason || '-'}`;
  db.prepare(`INSERT INTO posts (title, body, category, status, author, created_at, updated_at)
    VALUES (?, ?, '메뉴제안', 'pending', ?, ?, ?)`).run(`[메뉴 제안] ${name}`, body, nickname, now(), now());
  auth.sendJson(res, 201, { ok: true, message: '제안이 접수되었습니다. 관리자 검수 후 공개됩니다.' });
});

route('POST', '/api/submissions', async ({ req, res }) => {
  const bucket = `submit:${clientIp(req)}`;
  const limit = auth.rateCheck(bucket, 10, 3600 * 1000);
  if (!limit.ok) return auth.sendJson(res, 429, { error: '잠시 후 다시 제안해 주세요.' });
  const b = await parseJson(req);
  const id = cms.createSubmission(String(b.kind || ''), b.payload, b.nickname);
  auth.rateHit(bucket, 3600 * 1000);
  auth.sendJson(res, 201, { ok: true, id, message: '제안이 접수되었습니다. 관리자 승인 후 메뉴·꿀조합에 공개됩니다.' });
});

route('POST', '/api/recommend', async ({ req, res }) => {
  const b = await parseJson(req);
  const site = cms.buildSiteConfig(false);
  const personas = site.personas;
  const result = recommend(site.foods, personas, b);
  auth.sendJson(res, 200, result);
});

/* ============================ 인증 API ============================ */

route('POST', '/api/auth/login', async ({ req, res }) => {
  const b = await parseJson(req);
  const username = cms.cleanString(b.username, 40);
  const key = `${clientIp(req)}|${username.toLowerCase()}`;
  const lock = auth.loginLockState(key);
  if (!lock.ok) {
    return auth.sendJson(res, 429, { error: `로그인 시도가 너무 많습니다. ${Math.ceil((lock.retryAfter || 900) / 60)}분 후 다시 시도해 주세요.` });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND active = 1').get(username);
  if (!user || !auth.verifyPassword(String(b.password || ''), user.password_hash)) {
    auth.recordLoginFail(key);
    return auth.sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
  }
  auth.clearLoginFails(key);
  const { token, maxAge } = auth.createSession(user.id);
  cms.audit({ id: user.id, username: user.username }, 'auth.login', user.username);
  res.setHeader('Set-Cookie', auth.sessionCookie(token, maxAge));
  const session = auth.currentSession({ headers: { cookie: `mpk_session=${encodeURIComponent(token)}` } });
  auth.sendJson(res, 200, { user: session.user, csrf: session.csrf });
});

route('POST', '/api/auth/logout', async ({ req, res }) => {
  const session = auth.currentSession(req);
  if (session) cms.audit(session.user, 'auth.logout', session.user.username);
  auth.destroySession(req);
  res.setHeader('Set-Cookie', auth.clearCookie());
  auth.sendJson(res, 200, { ok: true });
});

route('GET', '/api/auth/me', async ({ req, res }) => {
  const session = auth.currentSession(req);
  if (!session) return auth.sendJson(res, 200, { user: null });
  auth.sendJson(res, 200, { user: session.user, csrf: session.csrf, roles: auth.ROLE_PERMS });
});

/* ============================ 관리자 API ============================ */
const A = '/api/admin';

route('GET', `${A}/dashboard`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'read'); if (!s) return;
  const count = (sql, ...p) => db.prepare(sql).get(...p).c;
  const docs = db.prepare('SELECT doc_key, status, updated_at FROM cms_docs').all();
  const foods = JSON.parse(db.prepare("SELECT published FROM cms_docs WHERE doc_key='foods'").get().published);
  const catCount = {};
  cms.FOOD_CATEGORIES.forEach((c) => { catCount[c] = 0; });
  foods.forEach((f) => { catCount[f.category] = (catCount[f.category] || 0) + 1; });
  const lastBackup = backup.listBackups()[0] || null;
  auth.sendJson(res, 200, {
    pendingDocs: docs.filter((d) => d.status === 'pending').map((d) => d.doc_key),
    draftDocs: docs.filter((d) => d.status === 'draft').length,
    pendingPosts: count("SELECT COUNT(*) AS c FROM posts WHERE status = 'pending'"),
    publishedPosts: count("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'"),
    foodCount: foods.length,
    categoryCounts: catCount,
    uploadCount: count('SELECT COUNT(*) AS c FROM uploads'),
    userCount: count('SELECT COUNT(*) AS c FROM users'),
    recentActivity: db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 8').all(),
    lastBackup,
  });
});

/* ----- CMS 문서 ----- */
route('GET', `${A}/docs`, async ({ req, res }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  auth.sendJson(res, 200, { items: cms.listDocs() });
});

route('GET', `${A}/docs/:key`, async ({ req, res, params }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  const doc = cms.getDoc(params.key);
  if (!doc) return auth.sendJson(res, 404, { error: '콘텐츠를 찾을 수 없습니다.' });
  auth.sendJson(res, 200, doc);
});

route('PUT', `${A}/docs/:key`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  const b = await parseJson(req, MAX_JSON_BODY);
  auth.sendJson(res, 200, cms.saveDraft(params.key, b.data !== undefined ? b.data : b, s.user));
});

route('POST', `${A}/docs/:key/request`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'request'); if (!s) return;
  auth.sendJson(res, 200, cms.requestReview(params.key, s.user));
});

route('POST', `${A}/docs/:key/publish`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  auth.sendJson(res, 200, cms.publish(params.key, s.user));
});

route('POST', `${A}/docs/:key/reject`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  const b = await parseJson(req);
  auth.sendJson(res, 200, cms.reject(params.key, s.user, cms.cleanString(b.reason, 200)));
});

route('GET', `${A}/docs/:key/versions`, async ({ req, res, params }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  auth.sendJson(res, 200, { items: cms.listVersions(params.key) });
});

route('POST', `${A}/versions/:id/restore`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  auth.sendJson(res, 200, cms.restoreVersion(Number(params.id), s.user));
});

/* ----- 게시판 ----- */
route('GET', `${A}/submissions`, async ({ req, res, query }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  const status = ['pending', 'approved', 'rejected'].includes(query.get('status')) ? query.get('status') : 'pending';
  auth.sendJson(res, 200, { items: cms.listSubmissions(status) });
});

route('POST', `${A}/submissions/:id/approve`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  auth.sendJson(res, 200, cms.approveSubmission(Number(params.id), s.user));
});

route('POST', `${A}/submissions/:id/reject`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  const b = await parseJson(req);
  auth.sendJson(res, 200, cms.rejectSubmission(Number(params.id), s.user, b.reason));
});

route('GET', `${A}/posts`, async ({ req, res, query }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  const status = query.get('status');
  const rows = status
    ? db.prepare('SELECT * FROM posts WHERE status = ? ORDER BY id DESC LIMIT 300').all(status)
    : db.prepare('SELECT * FROM posts ORDER BY id DESC LIMIT 300').all();
  auth.sendJson(res, 200, { items: rows.map((r) => mapPost(r)), categories: POST_CATEGORIES });
});

route('POST', `${A}/posts`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  const v = validatePost(await parseJson(req));
  const r = db.prepare(`INSERT INTO posts (title, body, category, image, status, pinned, author, author_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`).run(v.title, v.body, v.category, v.image, v.pinned, s.user.displayName || s.user.username, s.user.id, now(), now());
  cms.audit(s.user, 'post.create', `post ${r.lastInsertRowid}`, v.title);
  auth.sendJson(res, 201, mapPost(db.prepare('SELECT * FROM posts WHERE id = ?').get(r.lastInsertRowid)));
});

route('PUT', `${A}/posts/:id`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  const id = Number(params.id);
  const cur = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
  if (!cur) return auth.sendJson(res, 404, { error: '게시글을 찾을 수 없습니다.' });
  const v = validatePost(await parseJson(req));
  // 편집자가 게시된 글을 수정하면 다시 승인 대기 상태로 전환
  let status = cur.status;
  if (cur.status === 'published' && s.user.role !== 'admin') status = 'pending';
  db.prepare(`UPDATE posts SET title=?, body=?, category=?, image=?, pinned=?, status=?, updated_at=? WHERE id=?`)
    .run(v.title, v.body, v.category, v.image, v.pinned, status, now(), id);
  cms.audit(s.user, 'post.update', `post ${id}`, v.title);
  auth.sendJson(res, 200, mapPost(db.prepare('SELECT * FROM posts WHERE id = ?').get(id)));
});

route('POST', `${A}/posts/:id/request`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'request'); if (!s) return;
  db.prepare("UPDATE posts SET status = 'pending', updated_at = ? WHERE id = ? AND status = 'draft'").run(now(), Number(params.id));
  cms.audit(s.user, 'post.request', `post ${params.id}`);
  auth.sendJson(res, 200, { ok: true });
});

route('POST', `${A}/posts/:id/publish`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  const id = Number(params.id);
  db.prepare("UPDATE posts SET status = 'published', published_at = ?, approved_by = ?, updated_at = ? WHERE id = ?")
    .run(now(), s.user.id, now(), id);
  cms.audit(s.user, 'post.publish', `post ${id}`);
  auth.sendJson(res, 200, { ok: true });
});

route('POST', `${A}/posts/:id/reject`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'publish'); if (!s) return;
  db.prepare("UPDATE posts SET status = 'draft', updated_at = ? WHERE id = ?").run(now(), Number(params.id));
  cms.audit(s.user, 'post.reject', `post ${params.id}`);
  auth.sendJson(res, 200, { ok: true });
});

route('DELETE', `${A}/posts/:id`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  db.prepare('DELETE FROM posts WHERE id = ?').run(Number(params.id));
  cms.audit(s.user, 'post.delete', `post ${params.id}`);
  auth.sendJson(res, 200, { ok: true });
});

/* ----- 이미지 업로드 ----- */
const IMAGE_TYPES = [
  { mime: 'image/png', ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
  { mime: 'image/gif', ext: 'gif', magic: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', ext: 'webp', magic: [0x52, 0x49, 0x46, 0x46] }, // RIFF....WEBP
];

route('GET', `${A}/uploads`, async ({ req, res }) => {
  if (!auth.requirePerm(req, res, 'read')) return;
  const rows = db.prepare('SELECT * FROM uploads ORDER BY id DESC LIMIT 300').all();
  auth.sendJson(res, 200, {
    items: rows.map((r) => ({ id: r.id, name: r.original_name, url: `/uploads/${r.stored_name}`, mime: r.mime, size: r.size, createdAt: r.created_at })),
  });
});

route('POST', `${A}/uploads`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  const b = await parseJson(req, MAX_UPLOAD_BODY);
  const m = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.dataUrl || ''));
  if (!m) return auth.sendJson(res, 400, { error: 'PNG, JPG, GIF, WEBP 이미지만 업로드할 수 있습니다.' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
    return auth.sendJson(res, 400, { error: '이미지는 3MB 이하여야 합니다.' });
  }
  const type = IMAGE_TYPES.find((t) => t.mime === m[1]);
  const magicOk = type.magic.every((byte, i) => buf[i] === byte)
    && (type.mime !== 'image/webp' || buf.slice(8, 12).toString('ascii') === 'WEBP');
  if (!magicOk) return auth.sendJson(res, 400, { error: '실제 이미지 파일이 아닙니다.' });
  const stored = `${crypto.randomBytes(12).toString('hex')}.${type.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), buf);
  const original = cms.cleanString(b.name, 120) || stored;
  const r = db.prepare('INSERT INTO uploads (original_name, stored_name, mime, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(original, stored, type.mime, buf.length, s.user.id, now());
  cms.audit(s.user, 'upload.create', original, stored);
  auth.sendJson(res, 201, { id: r.lastInsertRowid, url: `/uploads/${stored}`, name: original });
});

route('DELETE', `${A}/uploads/:id`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'edit'); if (!s) return;
  const row = db.prepare('SELECT * FROM uploads WHERE id = ?').get(Number(params.id));
  if (!row) return auth.sendJson(res, 404, { error: '파일을 찾을 수 없습니다.' });
  const file = path.join(UPLOAD_DIR, row.stored_name);
  if (fs.existsSync(file)) fs.unlinkSync(file);
  db.prepare('DELETE FROM uploads WHERE id = ?').run(row.id);
  cms.audit(s.user, 'upload.delete', row.original_name);
  auth.sendJson(res, 200, { ok: true });
});

/* ----- 사용자 · 권한 ----- */
route('GET', `${A}/users`, async ({ req, res }) => {
  if (!auth.requirePerm(req, res, 'users')) return;
  const rows = db.prepare('SELECT id, username, display_name, role, active, created_at FROM users ORDER BY id').all();
  auth.sendJson(res, 200, {
    items: rows.map((u) => ({ id: u.id, username: u.username, displayName: u.display_name, role: u.role, active: !!u.active, createdAt: u.created_at })),
    roles: Object.keys(auth.ROLE_PERMS).map((r) => ({ value: r, label: auth.ROLE_LABEL[r], perms: auth.ROLE_PERMS[r] })),
  });
});

route('POST', `${A}/users`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'users'); if (!s) return;
  const b = await parseJson(req);
  const username = cms.cleanString(b.username, 30);
  const password = String(b.password || '');
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) return auth.sendJson(res, 400, { error: '아이디는 영문/숫자/._- 3~30자로 입력해 주세요.' });
  if (password.length < 8) return auth.sendJson(res, 400, { error: '비밀번호는 8자 이상이어야 합니다.' });
  if (!auth.ROLE_PERMS[b.role]) return auth.sendJson(res, 400, { error: '권한을 선택해 주세요.' });
  try {
    db.prepare('INSERT INTO users (username, display_name, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
      .run(username, cms.cleanString(b.displayName, 30) || username, auth.hashPassword(password), b.role, now());
  } catch {
    return auth.sendJson(res, 409, { error: '이미 사용 중인 아이디입니다.' });
  }
  cms.audit(s.user, 'user.create', username, b.role);
  auth.sendJson(res, 201, { ok: true });
});

route('PUT', `${A}/users/:id`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'users'); if (!s) return;
  const id = Number(params.id);
  const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!cur) return auth.sendJson(res, 404, { error: '사용자를 찾을 수 없습니다.' });
  const b = await parseJson(req);
  const role = auth.ROLE_PERMS[b.role] ? b.role : cur.role;
  const active = b.active === undefined ? cur.active : (b.active ? 1 : 0);
  // 마지막 최고관리자 보호
  const adminsLeft = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND active=1 AND id != ?").get(id).c;
  if (cur.role === 'admin' && (role !== 'admin' || !active) && adminsLeft === 0) {
    return auth.sendJson(res, 400, { error: '최고관리자는 최소 1명 필요합니다.' });
  }
  if (id === s.user.id && (role !== 'admin' || !active)) {
    return auth.sendJson(res, 400, { error: '본인 계정의 권한/활성 상태는 변경할 수 없습니다.' });
  }
  const displayName = b.displayName !== undefined ? cms.cleanString(b.displayName, 30) || cur.display_name : cur.display_name;
  db.prepare('UPDATE users SET role = ?, active = ?, display_name = ? WHERE id = ?').run(role, active, displayName, id);
  if (b.password) {
    if (String(b.password).length < 8) return auth.sendJson(res, 400, { error: '비밀번호는 8자 이상이어야 합니다.' });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(auth.hashPassword(String(b.password)), id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  if (!active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  cms.audit(s.user, 'user.update', cur.username, `role=${role} active=${active}`);
  auth.sendJson(res, 200, { ok: true });
});

/* ----- 이력 · 백업 ----- */
route('GET', `${A}/audit`, async ({ req, res, query }) => {
  if (!auth.requirePerm(req, res, 'audit')) return;
  const limit = Math.min(500, Number(query.get('limit')) || 200);
  auth.sendJson(res, 200, { items: db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit) });
});

route('GET', `${A}/backups`, async ({ req, res }) => {
  if (!auth.requirePerm(req, res, 'backup')) return;
  auth.sendJson(res, 200, { items: backup.listBackups() });
});

route('POST', `${A}/backups`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'backup'); if (!s) return;
  const item = backup.createBackup();
  cms.audit(s.user, 'backup.create', item.name);
  auth.sendJson(res, 201, item);
});

route('GET', `${A}/backups/:name/download`, async ({ req, res, params }) => {
  if (!auth.requirePerm(req, res, 'backup')) return;
  const file = backup.safeName(params.name);
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${path.basename(file)}"` });
  fs.createReadStream(file).pipe(res);
}, { raw: true });

route('DELETE', `${A}/backups/:name`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'backup'); if (!s) return;
  backup.deleteBackup(params.name);
  cms.audit(s.user, 'backup.delete', params.name);
  auth.sendJson(res, 200, { ok: true });
});

route('POST', `${A}/backups/:name/restore`, async ({ req, res, params }) => {
  const s = auth.requirePerm(req, res, 'backup'); if (!s) return;
  const b = await parseJson(req);
  if (b.confirm !== 'RESTORE') return auth.sendJson(res, 400, { error: '확인 문구(RESTORE)를 입력해 주세요.' });
  const result = backup.restoreBackup(params.name);
  cms.audit(s.user, 'backup.restore', params.name);
  auth.sendJson(res, 200, result);
});

route('GET', `${A}/export`, async ({ req, res }) => {
  const s = auth.requirePerm(req, res, 'backup'); if (!s) return;
  cms.audit(s.user, 'backup.export', 'json');
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="menupickai-content.json"' });
  res.end(JSON.stringify(backup.exportJson(), null, 2));
}, { raw: true });

/* ---------- 디스패처 ---------- */
async function handleApi(req, res, url) {
  const pathname = url.pathname;
  let matchedPath = false;
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    matchedPath = true;
    if (r.method !== req.method) continue;
    const params = {};
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    try {
      await r.handler({ req, res, params, query: url.searchParams, url });
    } catch (err) {
      const status = err.status || (err instanceof cms.ValidationError ? 400 : 500);
      if (status === 500) console.error('[API ERROR]', req.method, pathname, err);
      if (!res.headersSent) auth.sendJson(res, status, { error: status === 500 ? '서버 오류가 발생했습니다.' : err.message });
    }
    return true;
  }
  if (matchedPath) auth.sendJson(res, 405, { error: '허용되지 않은 요청입니다.' });
  else auth.sendJson(res, 404, { error: 'API를 찾을 수 없습니다.' });
  return true;
}

module.exports = { handleApi, POST_CATEGORIES, valueScore };
