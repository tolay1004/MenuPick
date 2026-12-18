'use strict';
/**
 * 관리자 인증 · 세션 · 권한(RBAC) · 로그인 시도 제한 · CSRF 보호
 */
const crypto = require('crypto');
const { db, now } = require('./db');

const SESSION_HOURS = Number(process.env.SESSION_HOURS || 8);
const COOKIE_NAME = 'mpk_session';
const SECURE_COOKIE = process.env.SECURE_COOKIE === '1';

// 역할별 권한
// read: 관리자 화면 열람 / edit: 임시저장·업로드·글 작성 / request: 검수 요청
// publish: 승인·게시·버전복원·글 승인 / users: 사용자·권한 관리 / backup: 백업·복구 / audit: 이력 열람
const ROLE_PERMS = {
  admin: ['read', 'edit', 'request', 'publish', 'users', 'backup', 'audit'],
  editor: ['read', 'edit', 'request'],
  viewer: ['read'],
};
const ROLE_LABEL = { admin: '최고관리자', editor: '편집자', viewer: '열람자' };

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
}

function can(user, perm) {
  return !!user && (ROLE_PERMS[user.role] || []).includes(perm);
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  const expires = Date.now() + SESSION_HOURS * 3600 * 1000;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, user_id, csrf, expires_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, csrf, expires);
  return { token, maxAge: SESSION_HOURS * 3600 };
}

function sessionCookie(token, maxAge) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${SECURE_COOKIE ? '; Secure' : ''}`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function destroySession(req) {
  const token = parseCookies(req)[COOKIE_NAME];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

/** 현재 요청의 로그인 사용자 및 CSRF 토큰 반환 (없으면 null) */
function currentSession(req) {
  const token = parseCookies(req)[COOKIE_NAME];
  if (!token) return null;
  const row = db.prepare(`
    SELECT s.csrf, s.expires_at, u.id, u.username, u.display_name, u.role, u.active
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?`).get(sha256(token));
  if (!row) return null;
  if (row.expires_at < Date.now() || !row.active) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    return null;
  }
  return {
    user: { id: row.id, username: row.username, displayName: row.display_name, role: row.role, roleLabel: ROLE_LABEL[row.role] },
    csrf: row.csrf,
  };
}

/**
 * 관리자 API 접근 제어. 권한이 없으면 응답을 보내고 null 반환.
 * 상태 변경 요청(POST/PUT/DELETE)은 X-CSRF-Token 헤더가 필요합니다.
 */
function requirePerm(req, res, perm) {
  const session = currentSession(req);
  if (!session) {
    send401(res);
    return null;
  }
  if (!can(session.user, perm)) {
    sendJson(res, 403, { error: '이 작업을 수행할 권한이 없습니다.' });
    return null;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (req.headers['x-csrf-token'] !== session.csrf) {
      sendJson(res, 403, { error: '보안 토큰이 올바르지 않습니다. 새로고침 후 다시 시도해 주세요.' });
      return null;
    }
  }
  return session;
}

function send401(res) {
  sendJson(res, 401, { error: '로그인이 필요합니다.' });
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

/* ---------- 로그인 시도 제한 (IP+아이디 기준, 5회 실패 시 15분 잠금) ---------- */
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

function rateCheck(bucket, limit, windowMs) {
  const t = Date.now();
  const row = db.prepare('SELECT count, reset_at FROM rate_limits WHERE bucket = ?').get(bucket);
  if (!row || row.reset_at < t) {
    db.prepare('INSERT OR REPLACE INTO rate_limits (bucket, count, reset_at) VALUES (?, 0, ?)').run(bucket, t + windowMs);
    return { ok: true, count: 0 };
  }
  return { ok: row.count < limit, count: row.count, retryAfter: Math.ceil((row.reset_at - t) / 1000) };
}

function rateHit(bucket, windowMs) {
  const t = Date.now();
  db.prepare(`INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET count = count + 1`).run(bucket, t + windowMs);
}

function loginLockState(key) {
  return rateCheck(`login:${key}`, MAX_FAILS, LOCK_MS);
}

function recordLoginFail(key) {
  rateHit(`login:${key}`, LOCK_MS);
}

function clearLoginFails(key) {
  db.prepare('DELETE FROM rate_limits WHERE bucket = ?').run(`login:${key}`);
}

/** 최초 실행 시 관리자 계정 생성. ADMIN_PASSWORD 환경변수가 없으면 임의 비밀번호를 콘솔에 1회 출력 */
function ensureBootstrapAdmin() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return null;
  const fromEnv = !!process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  db.prepare('INSERT INTO users (username, display_name, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
    .run('admin', '최고관리자', hashPassword(password), 'admin', now());
  return fromEnv ? '(ADMIN_PASSWORD 환경변수 값 사용)' : password;
}

module.exports = {
  ROLE_PERMS, ROLE_LABEL, can, hashPassword, verifyPassword, createSession, sessionCookie, clearCookie,
  destroySession, currentSession, requirePerm, sendJson, send401, loginLockState, recordLoginFail,
  clearLoginFails, rateCheck, rateHit, ensureBootstrapAdmin,
};
