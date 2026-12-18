'use strict';
/**
 * menupickai 서버 진입점
 *  - 사용자 사이트:  http://localhost:3000/
 *  - 관리자 페이지:  http://localhost:3000/admin/
 *  - 실행: npm start  (환경변수: PORT, HOST, ADMIN_PASSWORD, DATA_DIR, SECURE_COOKIE)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { ROOT, UPLOAD_DIR } = require('./db');
const cms = require('./cms');
const auth = require('./auth');
const { handleApi } = require('./routes');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const PUBLIC_DIR = path.join(ROOT, 'public');
const ADMIN_DIR = path.join(ROOT, 'admin');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
};

function serveFile(res, baseDir, relPath) {
  const decoded = decodeURIComponent(relPath);
  const full = path.normalize(path.join(baseDir, decoded));
  if (!full.startsWith(path.normalize(baseDir + path.sep)) && full !== path.normalize(baseDir)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const type = MIME[path.extname(full).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    fs.createReadStream(full).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400); return res.end('Bad Request');
  }
  const p = url.pathname;

  try {
    if (p.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (p.startsWith('/uploads/')) {
      // 업로드 파일은 DB 에 등록된 안전한 이름만 허용
      const name = path.basename(p);
      if (!/^[a-f0-9]{24}\.(png|jpg|gif|webp)$/.test(name)) { res.writeHead(404); return res.end(); }
      return serveFile(res, UPLOAD_DIR, name);
    }
    if (p === '/admin' || p === '/admin/') return serveFile(res, ADMIN_DIR, 'index.html');
    if (p.startsWith('/admin/')) return serveFile(res, ADMIN_DIR, p.slice('/admin/'.length));
    if (p === '/' ) return serveFile(res, PUBLIC_DIR, 'index.html');
    return serveFile(res, PUBLIC_DIR, p.slice(1));
  } catch (err) {
    console.error('[SERVER ERROR]', err);
    if (!res.headersSent) auth.sendJson(res, 500, { error: '서버 오류가 발생했습니다.' });
  }
});

function start() {
  cms.ensureDefaults();
  const initialPassword = auth.ensureBootstrapAdmin();
  server.listen(PORT, HOST, () => {
    console.log('');
    console.log('  menupickai 서버가 실행되었습니다.');
    console.log(`  · 사이트     : http://localhost:${PORT}/`);
    console.log(`  · 관리자     : http://localhost:${PORT}/admin/`);
    if (initialPassword) {
      console.log('');
      console.log('  ※ 최초 관리자 계정이 생성되었습니다. (이 메시지는 한 번만 표시됩니다)');
      console.log('    아이디: admin');
      console.log(`    임시 비밀번호: ${initialPassword}`);
      console.log('    로그인 후 반드시 [사용자·권한]에서 비밀번호를 변경하세요.');
    }
    console.log('');
  });
}

if (require.main === module) start();

module.exports = { server, start };
