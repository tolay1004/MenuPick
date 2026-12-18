'use strict';
/**
 * 데이터베이스 연결 및 스키마 정의 (Node 내장 node:sqlite 사용, 외부 의존성 없음)
 * DB 파일: data/menupickai.db
 */
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
for (const dir of [DATA_DIR, UPLOAD_DIR, BACKUP_DIR]) fs.mkdirSync(dir, { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'menupickai.db');
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','editor','viewer')),
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf       TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- 콘텐츠 문서: 키(theme, site, nav, sections, foods, combos, personas) 단위로 임시저장본(draft)과 게시본(published)을 분리
CREATE TABLE IF NOT EXISTS cms_docs (
  doc_key      TEXT PRIMARY KEY,
  draft        TEXT NOT NULL,
  published    TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','pending','published')),
  updated_at   TEXT NOT NULL,
  updated_by   INTEGER,
  published_at TEXT,
  published_by INTEGER
);

-- 버전 이력 (게시할 때마다 이전 게시본을 저장 → 이전 버전 복원 가능)
CREATE TABLE IF NOT EXISTS versions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_key    TEXT NOT NULL,
  snapshot   TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at TEXT NOT NULL
);

-- 게시판 (공지/이벤트/메뉴제안)
CREATE TABLE IF NOT EXISTS posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL DEFAULT '',
  category     TEXT NOT NULL DEFAULT '공지',
  image        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','published')),
  pinned       INTEGER NOT NULL DEFAULT 0,
  author       TEXT NOT NULL DEFAULT '',
  author_id    INTEGER,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  published_at TEXT,
  approved_by  INTEGER
);

-- 이용자 제안 (메뉴·꿀조합). 관리자 승인 시 foods/combos 콘텐츠에 반영됩니다.
CREATE TABLE IF NOT EXISTS submissions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL CHECK (kind IN ('menu','combo')),
  payload     TEXT NOT NULL,
  nickname    TEXT NOT NULL DEFAULT '익명',
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reason      TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by INTEGER
);

CREATE TABLE IF NOT EXISTS uploads (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  original_name TEXT NOT NULL,
  stored_name   TEXT NOT NULL UNIQUE,
  mime          TEXT NOT NULL,
  size          INTEGER NOT NULL,
  uploaded_by   INTEGER,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER,
  username   TEXT NOT NULL DEFAULT '',
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket     TEXT PRIMARY KEY,
  count      INTEGER NOT NULL,
  reset_at   INTEGER NOT NULL
);
`);

function now() {
  return new Date().toISOString();
}

module.exports = { db, now, ROOT, DATA_DIR, UPLOAD_DIR, BACKUP_DIR, DB_FILE };
