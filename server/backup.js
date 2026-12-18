'use strict';
/**
 * 데이터 백업 · 복구
 * - 백업: VACUUM INTO 로 DB 전체 스냅샷 생성 + 업로드 이미지 폴더 복사
 * - 복구: 백업 DB를 ATTACH 하여 콘텐츠 테이블(cms_docs, versions, posts, uploads)을 교체 (복구 전 자동 백업)
 * - 내보내기: 콘텐츠를 JSON 파일로 내려받기 (사람이 읽을 수 있는 형식)
 */
const fs = require('fs');
const path = require('path');
const { db, now, BACKUP_DIR, UPLOAD_DIR } = require('./db');
const { DOC_KEYS } = require('./cms');

const NAME_RE = /^backup-[0-9TZ-]+\.db$/;

// 밀리초까지 포함 + 동일 이름이 있으면 번호를 붙여 덮어쓰기/충돌을 방지
function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function uniqueName() {
  const base = `backup-${stamp()}`;
  let name = `${base}.db`;
  let n = 1;
  while (fs.existsSync(path.join(BACKUP_DIR, name))) name = `${base}-${n++}.db`;
  return name;
}

function sqlQuote(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function createBackup() {
  const name = uniqueName();
  const file = path.join(BACKUP_DIR, name);
  db.exec(`VACUUM INTO ${sqlQuote(file)}`);
  const uploadsDir = `${file}_uploads`;
  if (fs.existsSync(UPLOAD_DIR)) fs.cpSync(UPLOAD_DIR, uploadsDir, { recursive: true });
  return describe(name);
}

function describe(name) {
  const file = path.join(BACKUP_DIR, name);
  const stat = fs.statSync(file);
  return { name, size: stat.size, createdAt: stat.mtime.toISOString() };
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => NAME_RE.test(f))
    .map(describe)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function safeName(name) {
  if (!NAME_RE.test(name)) throw new Error('잘못된 백업 파일 이름입니다.');
  const file = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(file)) throw new Error('백업 파일을 찾을 수 없습니다.');
  return file;
}

function deleteBackup(name) {
  const file = safeName(name);
  fs.unlinkSync(file);
  const dir = `${file}_uploads`;
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

/** 백업에서 콘텐츠 복구. 사용자/세션은 보존됩니다. */
function restoreBackup(name) {
  const file = safeName(name);
  createBackup(); // 복구 전 현재 상태 자동 백업
  db.exec(`ATTACH DATABASE ${sqlQuote(file)} AS bk`);
  try {
    db.exec('BEGIN');
    db.exec('DELETE FROM cms_docs');
    db.exec(`INSERT INTO cms_docs (doc_key, draft, published, status, updated_at, updated_by, published_at, published_by)
      SELECT doc_key, draft, published, status, updated_at, updated_by, published_at, published_by FROM bk.cms_docs`);
    db.exec('DELETE FROM versions');
    db.exec('INSERT INTO versions (id, doc_key, snapshot, note, created_by, created_at) SELECT id, doc_key, snapshot, note, created_by, created_at FROM bk.versions');
    db.exec('DELETE FROM posts');
    db.exec(`INSERT INTO posts (id, title, body, category, image, status, pinned, author, author_id, created_at, updated_at, published_at, approved_by)
      SELECT id, title, body, category, image, status, pinned, author, author_id, created_at, updated_at, published_at, approved_by FROM bk.posts`);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('DETACH DATABASE bk');
  }
  const uploadsDir = `${file}_uploads`;
  if (fs.existsSync(uploadsDir)) fs.cpSync(uploadsDir, UPLOAD_DIR, { recursive: true, force: false });
  return { restoredAt: now(), from: name };
}

/** 콘텐츠 JSON 내보내기 */
function exportJson() {
  const docs = {};
  for (const key of DOC_KEYS) {
    const row = db.prepare('SELECT draft, published, status FROM cms_docs WHERE doc_key = ?').get(key);
    if (row) docs[key] = { status: row.status, published: JSON.parse(row.published), draft: JSON.parse(row.draft) };
  }
  return {
    exportedAt: now(),
    app: 'menupickai',
    documents: docs,
    posts: db.prepare('SELECT * FROM posts ORDER BY id').all(),
    uploads: db.prepare('SELECT original_name, stored_name, mime, size, created_at FROM uploads ORDER BY id').all(),
  };
}

module.exports = { createBackup, listBackups, deleteBackup, restoreBackup, exportJson, safeName };
