'use strict';

/**
 * MyCampusCircle 路由装配（A0 独占，任何实施包不得修改）
 *
 * 路由模块约定：server/routes/<module>.js 导出数组
 *   [{ method: 'GET', path: '/api/v1/feed', handler: (ctx) => data }]
 * handler 返回 data，由本文件统一包成 { ok: true, data }。
 * 抛错请使用 lib/util 的 ApiError('CODE', 'message', status)。
 *
 * 新增接口 = 新增自己的 routes 文件，不改这里的注册表。
 */

const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const U = require('./lib/util');
const http = require('./lib/http');

const PUBLIC_ROUTES = new Set([
  'POST /api/v1/auth/login',
  'GET /api/v1/auth/demo-accounts',
  'GET /api/v1/health',
  'GET /api/v1/meta',
  'GET /api/v1/feed',
  'GET /api/v1/items/:id',
  'GET /api/v1/categories',
  'GET /api/v1/themes',
  'POST /api/v1/admin/login',
]);

let routes = null;

function compile(pathPattern) {
  const keys = [];
  const regex = new RegExp(
    '^' +
      pathPattern.replace(/:[a-zA-Z]+/g, (m) => {
        keys.push(m.slice(1));
        return '([^/]+)';
      }) +
      '$'
  );
  return { regex, keys };
}

function loadRoutes() {
  if (routes) return routes;
  routes = [];
  const dir = path.join(__dirname, 'routes');
  fs.readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .forEach((file) => {
      try {
        const mod = require(path.join(dir, file));
        if (!Array.isArray(mod)) {
          console.warn(`[mcc:router] ${file} 未导出 routes 数组，已跳过`);
          return;
        }
        mod.forEach((r) => {
          if (!r || !r.method || !r.path || typeof r.handler !== 'function') {
            console.warn(`[mcc:router] ${file} 中存在不合法路由，已跳过`);
            return;
          }
          const { regex, keys } = compile(r.path);
          routes.push({ ...r, regex, keys, source: file });
        });
      } catch (err) {
        console.warn(`[mcc:router] 加载 ${file} 失败：${err.message}`);
      }
    });
  return routes;
}

function resolveUser(req) {
  const raw = req.headers['x-mcc-user'];
  if (!raw) return null;
  const token = String(raw);
  const db = store.get();
  const session = (db.sessions || []).find((s) => s.token === token);
  return U.userById(session ? session.userId : token);
}

function idempotentReplay(req, user) {
  const key = req.headers['idempotency-key'];
  if (!key) return null;
  const db = store.get();
  const rec = (db.idempotency || []).find(
    (r) => r.key === key && r.userId === (user ? user.id : 'anon')
  );
  if (!rec) return null;
  if (Date.now() - new Date(rec.at).getTime() > 10 * 60 * 1000) return null;
  return rec.data;
}

function rememberIdempotent(req, user, data) {
  const key = req.headers['idempotency-key'];
  if (!key) return;
  const db = store.get();
  db.idempotency = db.idempotency || [];
  db.idempotency.unshift({
    key,
    userId: user ? user.id : 'anon',
    at: U.nowISO(),
    data,
  });
  db.idempotency = db.idempotency.slice(0, 200);
  store.save();
}

function tick() {
  try {
    const automation = require('./domain/automation');
    if (automation && typeof automation.flushDue === 'function') automation.flushDue();
  } catch (err) {
    // A3 尚未交付 automation 时忽略
  }
}

function parseQuery(url) {
  const out = {};
  url.searchParams.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

async function dispatch(req, res, url, body) {
  const list = loadRoutes();
  const match = list.find((r) => r.method === req.method && r.regex.test(url.pathname));
  if (!match) throw new U.ApiError('NOT_FOUND', '接口不存在', 404);

  const values = match.regex.exec(url.pathname).slice(1);
  const params = {};
  match.keys.forEach((k, i) => {
    params[k] = decodeURIComponent(values[i]);
  });

  const user = resolveUser(req);
  const key = `${match.method} ${match.path}`;
  const isAdminPath = match.path.startsWith('/api/v1/admin/');
  const needsAuth = !PUBLIC_ROUTES.has(key) && !isAdminPath;
  if (needsAuth && !user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);

  let admin = null;
  if (isAdminPath && key !== 'POST /api/v1/admin/login') {
    const token = req.headers['x-mcc-admin'];
    const found = token && (store.get().adminTokens || []).find((t) => t.token === token);
    if (!found) throw new U.ApiError('UNAUTHENTICATED', '管理后台登录已失效', 401);
    admin = { token, name: '南山大学 · 试点管理员' };
  }

  const ctx = {
    req,
    res,
    url,
    params,
    query: parseQuery(url),
    body: body || {},
    user,
    admin,
    route: match,
  };

  if (req.method === 'POST') {
    const replay = idempotentReplay(req, user);
    if (replay) return http.ok(res, replay, { 'Idempotency-Replay': 'true' });
  }

  const data = await match.handler(ctx);
  if (req.method === 'POST') rememberIdempotent(req, user, data);
  return http.ok(res, data);
}

module.exports = { dispatch, tick, loadRoutes, parseQuery };
