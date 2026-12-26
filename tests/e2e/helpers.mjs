// MyCampusCircle · A8 端到端测试公共工具
// 零第三方依赖：仅使用 Node 内置 fetch / assert / fs。
// 所有 8 个 mcc-*.test.mjs 共用本文件中的 HTTP 客户端、登录、轮询与断言。
//
// 设计原则：
//  1. 失败信息必须带 HTTP 状态码与响应体片段，方便直接定位；
//  2. 对契约中允许 WIP 两种返回包裹（如 actions 可能直接返回 view）做归一化，
//     但对鉴权 / 状态机 / 隐私等安全断言不做任何放宽；
//  3. 不依赖任何业务代码，不读取/写入工程 data/，种子隐私数据仅用于“反向断言”。

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export { assert };

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(HERE, '..', '..');

// run.mjs 默认在 4100 端口启动被测服务；也可用 MCC_E2E_BASE 指向已运行实例（调试用）。
export const PORT = Number(process.env.MCC_E2E_PORT || process.env.MCC_PORT || 4100);
export const BASE = process.env.MCC_E2E_BASE || `http://127.0.0.1:${PORT}`;
export const ADMIN_PASSWORD = process.env.MCC_ADMIN_PASSWORD || 'nanshan2026';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let seq = 0;
/** 生成全局唯一的测试数据前缀，避免重复运行时标题冲突。 */
export function unique(prefix = 'e2e') {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq}${Math.random().toString(36).slice(2, 6)}`;
}

/** 统一的步骤日志（带时间戳），便于在 CI 输出中定位进度。 */
export function step(name) {
  const t = new Date().toISOString().slice(11, 19);
  console.log(`    · [${t}] ${name}`);
}

/**
 * 统一请求。
 * @param {string} method HTTP 方法
 * @param {string} p       /api/v1 之后的路径（如 /me），或以 /api/、http 开头的完整路径
 * @param {object} [opts]
 * @param {object} [opts.body]       JSON 请求体
 * @param {string} [opts.token]      C 端用户令牌（x-mcc-user）
 * @param {string} [opts.adminToken] 管理端令牌（x-mcc-admin）
 * @param {object} [opts.headers]    额外请求头
 * @param {string} [opts.idempotencyKey] 显式幂等键；POST 默认自动生成唯一键
 * @param {boolean} [opts.raw]       不补 /api/v1 前缀（用于静态资源 / 路径穿越探测）
 */
export async function req(method, p, opts = {}) {
  const m = method.toUpperCase();
  let url;
  if (/^https?:\/\//.test(p)) url = p;
  else if (opts.raw || p.startsWith('/api/')) url = BASE + p;
  else url = BASE + '/api/v1' + (p.startsWith('/') ? p : '/' + p);

  const headers = { accept: 'application/json', ...(opts.headers || {}) };
  if (opts.token) headers['x-mcc-user'] = opts.token;
  if (opts.adminToken) headers['x-mcc-admin'] = opts.adminToken;

  let payload;
  if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(opts.body);
  }
  // 契约要求前端所有写请求带 Idempotency-Key；测试默认模拟该行为。
  if (m === 'POST' && opts.idempotencyKey !== null) {
    headers['idempotency-key'] = opts.idempotencyKey || unique('idem');
  }

  let res;
  let text = '';
  try {
    res = await fetch(url, { method: m, headers, body: payload, redirect: 'manual' });
    text = await res.text();
  } catch (e) {
    const err = new Error(`${m} ${p} 网络请求失败：${e && e.message ? e.message : e}`);
    err.network = true;
    err.cause = e;
    throw err;
  }

  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      /* 非 JSON 响应（如 SPA HTML）保持 json=null */
    }
  }
  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    text,
    json,
    data: json && json.ok ? json.data : undefined,
    error: json && json.ok === false ? json.error : undefined,
  };
}

export const get = (p, opts) => req('GET', p, opts);
export const post = (p, body, opts = {}) => req('POST', p, { ...opts, body });
export const patch = (p, body, opts = {}) => req('PATCH', p, { ...opts, body });
export const rawGet = (p, opts) => req('GET', p, { ...opts, raw: true });

/** 断言 HTTP 状态码（允许传入多个可接受值）。 */
export function assertStatus(r, expected, label = '请求') {
  const list = Array.isArray(expected) ? expected : [expected];
  assert.ok(
    list.includes(r.status),
    `${label}：期望 HTTP ${list.join('/')}，实际 ${r.status}；响应：${r.text.slice(0, 600)}`
  );
}

/** 断言统一错误信封中的 code。 */
export function assertCode(r, code, label = '请求') {
  assert.ok(r.error, `${label}：期望错误响应，实际成功 HTTP ${r.status}：${r.text.slice(0, 400)}`);
  assert.equal(
    r.error.code,
    code,
    `${label}：期望错误码 ${code}，实际 ${r.error.code}（HTTP ${r.status}）；响应：${r.text.slice(0, 500)}`
  );
}

/** 断言成功信封并返回 data，失败时打印响应体。 */
export function expectOk(r, label = '请求成功') {
  assert.equal(
    r.ok,
    true,
    `${label}：期望 ok=true（HTTP 2xx），实际 HTTP ${r.status}；响应：${r.text.slice(0, 800)}`
  );
  assert.ok(r.json && r.json.ok === true, `${label}：响应不是成功信封：${r.text.slice(0, 400)}`);
  return r.data;
}

/**
 * 轮询直到 fn 返回真值。AGENT_TASK §4.3 对机器人场景的硬性要求：
 * 最长 8 秒、每 500ms 一次（默认值即此）。
 */
export async function poll(fn, { timeout = 8000, interval = 500, label = '轮询条件' } = {}) {
  const start = Date.now();
  let lastErr;
  let lastValue;
  while (Date.now() - start < timeout) {
    try {
      lastValue = await fn();
      if (lastValue) return lastValue;
    } catch (e) {
      lastErr = e;
    }
    await sleep(interval);
  }
  throw new Error(
    `${label}：在 ${timeout}ms 内未满足。最后错误：${lastErr ? lastErr.message : '无'}；最后值：${safeStringify(lastValue)?.slice(0, 500)}`
  );
}

export function safeStringify(v) {
  try {
    return typeof v === 'string' ? v : JSON.stringify(v);
  } catch {
    return String(v);
  }
}

// ---- 业务语义归一化（契约允许 WIP 包裹差异） ----

/** 交换单动作接口契约要求返回 {exchange}，WIP 可能直接返回 ExchangeView，两者兼容。 */
export const asExchange = (data) => (data && data.exchange ? data.exchange : data);

/** 会话详情：data 可能是 ConversationDetail 或 {conversation,...}。 */
export const asConversationDetail = (data) => {
  if (!data) return null;
  if (data.conversation && (data.messages || data.other || data.item)) return data;
  if (data.id && Array.isArray(data.messages)) {
    return { conversation: data, other: data.other, item: data.item, messages: data.messages };
  }
  return data;
};
export const conversationIdOf = (data) =>
  (data && data.conversation && data.conversation.id) || (data && data.id) || null;

// ---- 登录态缓存（同一运行进程内 8 个文件共享） ----
const userTokens = new Map();
let adminTokenCached = null;

/** 走 POST /auth/login 换取 token；演示工程也接受直接使用 userId 作为 x-mcc-user。 */
export async function login(userId, { force = false } = {}) {
  if (!force && userTokens.has(userId)) return userTokens.get(userId);
  const r = await post('/auth/login', { userId }, { idempotencyKey: unique('login') });
  assertStatus(r, 200, `用户 ${userId} 登录`);
  const token = r.data && r.data.token;
  assert.ok(token, `用户 ${userId} 登录响应缺少 token：${r.text.slice(0, 400)}`);
  userTokens.set(userId, token);
  return token;
}

export async function adminLogin(password = ADMIN_PASSWORD, { force = false } = {}) {
  if (!force && adminTokenCached) return adminTokenCached;
  const r = await post('/admin/login', { password }, { idempotencyKey: unique('adm-login') });
  assertStatus(r, 200, '管理员登录');
  const token = r.data && r.data.token;
  assert.ok(token, `管理员登录缺少 token：${r.text.slice(0, 400)}`);
  adminTokenCached = token;
  return token;
}

// ---- 种子隐私数据：仅用于“反向断言 C 端不泄露” ----
const FALLBACK_SECRETS = [
  '林嘉禾', '2023****17', 'linxiaoman@nanshan.edu.cn',
  '陈屿舟', '2021****03', 'chenyu@nanshan.edu.cn',
  '苏念之', '2022****28', 'sunian@nanshan.edu.cn',
  '周野', '2023****55', 'zhouye@nanshan.edu.cn',
  '何知遥', '2025****09', 'hezhi@nanshan.edu.cn',
  '顾笙', '2022****41', 'gusheng@nanshan.edu.cn',
  '白露', '2023****66', 'bailu@nanshan.edu.cn',
  '罗一鸣', '2024****32', 'luoyi@nanshan.edu.cn',
];

let secretCache = null;
let privacyCache = null;

async function loadSeedUsers() {
  const seedPath = path.join(PROJECT_ROOT, 'server', 'seed', 'mycampuscircle.seed.js');
  const mod = await import(pathToFileURL(seedPath).href);
  const seedFn = mod.seed || (mod.default && mod.default.seed);
  if (typeof seedFn !== 'function') throw new Error('seed 导出缺少 seed()');
  return seedFn().users;
}

/** 从工程种子读取全部真实姓名/学号/邮箱；失败时回退到与种子一致的内置清单。 */
export async function loadSecrets() {
  if (secretCache) return secretCache;
  try {
    const users = await loadSeedUsers();
    secretCache = users.flatMap((u) =>
      [u.realName, u.studentNo, u.email].filter((x) => typeof x === 'string' && x.length)
    );
    return secretCache;
  } catch {
    /* 种子不可读时使用内置清单 */
  }
  secretCache = FALLBACK_SECRETS.slice();
  return secretCache;
}

/**
 * 语义化隐私集合（关键：u4/u6/u7 的 realName 与公开 nickname 相同，
 * 这些名字本身就是公开昵称，不能作为“泄露”误判）。
 *
 * - hiddenNames：与昵称不同的完整真名（如 林嘉禾/陈屿舟/苏念之/何知遥/罗一鸣），C 端绝不可出现；
 * - studentNos：学号（种子已脱敏为 2023****17 形式），除本人 /me 外不可出现；
 * - emails：校园邮箱，除本人 /me 外不可出现；
 * - publicNicknames：真名即昵称的用户，其名字允许作为公开昵称出现。
 * - all：C 端任意响应/源码都应禁止的隐私串 = hiddenNames + studentNos + emails。
 */
export async function loadPrivacySets() {
  if (privacyCache) return privacyCache;
  let users;
  try {
    users = await loadSeedUsers();
  } catch {
    users = [
      { id: 'u1', nickname: '林小满', realName: '林嘉禾', studentNo: '2023****17', email: 'linxiaoman@nanshan.edu.cn' },
      { id: 'u2', nickname: '陈屿', realName: '陈屿舟', studentNo: '2021****03', email: 'chenyu@nanshan.edu.cn' },
      { id: 'u3', nickname: '苏念', realName: '苏念之', studentNo: '2022****28', email: 'sunian@nanshan.edu.cn' },
      { id: 'u4', nickname: '周野', realName: '周野', studentNo: '2023****55', email: 'zhouye@nanshan.edu.cn' },
      { id: 'u5', nickname: '何知', realName: '何知遥', studentNo: '2025****09', email: 'hezhi@nanshan.edu.cn' },
      { id: 'u6', nickname: '顾笙', realName: '顾笙', studentNo: '2022****41', email: 'gusheng@nanshan.edu.cn' },
      { id: 'u7', nickname: '白露', realName: '白露', studentNo: '2023****66', email: 'bailu@nanshan.edu.cn' },
      { id: 'u8', nickname: '罗一', realName: '罗一鸣', studentNo: '2024****32', email: 'luoyi@nanshan.edu.cn' },
    ];
  }
  const hiddenNames = [];
  const studentNos = [];
  const emails = [];
  const publicNicknames = [];
  for (const u of users) {
    if (u.realName) {
      if (u.nickname && u.realName === u.nickname) publicNicknames.push(u.realName);
      else hiddenNames.push(u.realName);
    }
    if (u.studentNo) studentNos.push(u.studentNo);
    if (u.email) emails.push(u.email);
  }
  privacyCache = {
    hiddenNames,
    studentNos,
    emails,
    publicNicknames,
    all: [...hiddenNames, ...studentNos, ...emails],
    /** /me 端点允许出现的本人隐私（本人邮箱 + 本人脱敏学号） */
    selfMeAllow: (userId) => {
      const u = users.find((x) => x.id === userId);
      return u ? [u.email, u.studentNo].filter(Boolean) : [];
    },
  };
  return privacyCache;
}

/**
 * 在一段响应文本中查找泄露的隐私串（真名/学号/邮箱 + 中国大陆手机号正则）。
 * 手机号正则带非数字边界，避免命中 13 位毫秒时间戳或长 ID。
 * @param {string} text 响应原文
 * @param {string[]} secrets 全部隐私串
 * @param {string[]} [allow] 该端点允许出现的隐私串（如 /me 允许本人邮箱与脱敏学号）
 */
export function findLeaks(text, secrets, allow = []) {
  if (!text) return [];
  const allowed = new Set(allow);
  const hits = secrets.filter((s) => !allowed.has(s) && text.includes(s));
  const phones = text.match(/(?<![0-9])1[3-9]\d{9}(?![0-9])/g) || [];
  for (const p of phones) if (!hits.includes(p)) hits.push(p);
  return hits;
}

/** 递归列出目录下指定扩展名的文本文件（用于页面源码隐私扫描）。 */
export function listTextFiles(dir, exts = ['.html', '.js', '.css', '.webmanifest', '.svg', '.json']) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // fixtures 是契约 §3.7 约定的前端 Mock 数据目录，单独评估，不纳入“实际页面源码”扫描。
      if (entry.name === 'fixtures' || entry.name === 'node_modules') continue;
      out.push(...listTextFiles(full, exts));
    } else if (exts.includes(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}
