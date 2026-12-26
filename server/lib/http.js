'use strict';

const fs = require('fs');
const path = require('path');
const { ApiError } = require('./util');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, payload, headers) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.writeHead(
    status,
    Object.assign(
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(body),
      },
      headers || {}
    )
  );
  res.end(body);
}

function ok(res, data, headers) {
  sendJson(res, 200, { ok: true, data: data === undefined ? {} : data }, headers);
}

function fail(res, err) {
  const status = err.status || 500;
  const code = err.code || 'INTERNAL';
  if (status >= 500) console.error('[mcc:http]', err);
  sendJson(res, status, {
    ok: false,
    error: { code, message: err.message || '服务器开小差了' },
  });
}

function readJson(req, limit) {
  const max = limit || 2 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(new ApiError('VALIDATION', '请求体过大', 413));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new ApiError('VALIDATION', '请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, rootDir, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { ok: false, error: { code: 'METHOD', message: '仅支持 GET' } });
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: { code: 'BAD_PATH', message: '路径不合法' } });
  }
  if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';
  if (pathname === '/') pathname = '/index.html';
  if (pathname.endsWith('/')) pathname += 'index.html';

  const target = path.join(rootDir, path.normalize(pathname));
  if (!target.startsWith(rootDir)) {
    return sendJson(res, 403, { ok: false, error: { code: 'FORBIDDEN', message: '禁止访问' } });
  }
  fs.stat(target, (err, stat) => {
    if (err || !stat.isFile()) {
      const fallback = path.join(rootDir, 'index.html');
      fs.readFile(fallback, (e, buf) => {
        if (e) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : buf);
      });
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const isAsset = ['.css', '.js', '.svg', '.png', '.webp', '.woff2'].includes(ext);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=60' : 'no-store',
      'Content-Length': stat.size,
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target).pipe(res);
  });
}

function listAddresses() {
  const os = require('os');
  const out = [];
  Object.values(os.networkInterfaces()).forEach((list) => {
    (list || []).forEach((net) => {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    });
  });
  return out;
}

module.exports = { sendJson, ok, fail, readJson, serveStatic, listAddresses, MIME };
