// E2E-8 · 安全与质量守卫：路径穿越、无令牌管理端、越权读取/操作交换单、
//         写接口幂等重放、C 端响应与页面源码隐私扫描（真名/学号/邮箱）。
// 对应 docs/04 E2E-8、docs/03 §4 错误码、AGENT_TASK §5 隐私检查。

import fs from 'node:fs';
import path from 'node:path';
import {
  assert,
  get,
  post,
  rawGet,
  login,
  expectOk,
  assertStatus,
  assertCode,
  step,
  unique,
  loadPrivacySets,
  findLeaks,
  listTextFiles,
  PROJECT_ROOT,
  BASE,
} from './helpers.mjs';

export const suite = 'E2E-8 安全 / 越权 / 幂等 / 隐私';

const TRAVERSAL_PAYLOADS = [
  '/..%2f..%2f..%2fWindows%2fwin.ini',
  '/%2e%2e/%2e%2e/%2e%2e/Windows/win.ini',
  '/..%5c..%5c..%5cWindows%5cwin.ini',
  '/..%2f..%2fserver.js',
  '/%2e%2e%2fserver%2ejs',
  '/server.js',
  '/package.json',
];
const LEAK_MARKERS = [
  '[fonts]', // Windows win.ini 特征
  'for 16-bit app support',
  'createServer', // server.js 源码特征
  'MCC_ADMIN_PASSWORD',
  'mycampuscircle.seed',
  '"scripts"', // package.json 特征
];

export default async function run() {
  const privacy = await loadPrivacySets();
  const secrets = privacy.all;

  // ---------- 1. 路径穿越 / 源码文件不得泄露 ----------
  step('路径穿越与敏感静态文件探测：不得读出工程文件内容');
  for (const payload of TRAVERSAL_PAYLOADS) {
    const r = await rawGet(payload);
    assert.ok(r.status < 500, `${payload} 不应导致 5xx，实际 ${r.status}`);
    for (const marker of LEAK_MARKERS) {
      assert.ok(
        !r.text.includes(marker),
        `路径 ${payload} 的响应中检测到敏感内容特征「${marker}」，存在路径穿越/源码泄露`
      );
    }
    // 若返回 JS，内容必须是浏览器脚本而非 Node 服务端源码
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('javascript') && r.text.includes('MCC_DATA_DIR')) {
      throw new Error(`${payload} 疑似返回了服务端源码（content-type=${ct}）`);
    }
  }

  // ---------- 2. 无管理令牌访问管理端 ----------
  step('无 x-mcc-admin 访问 /admin/overview → 401');
  let r = await get('/admin/overview');
  assertStatus(r, 401, '无令牌管理端');
  assertCode(r, 'UNAUTHENTICATED', '无令牌管理端');

  // ---------- 3. 未登录访问受保护 C 端 ----------
  step('未登录 GET /exchanges → 401');
  r = await get('/exchanges');
  assertStatus(r, 401, '未登录交换列表');
  assertCode(r, 'UNAUTHENTICATED', '未登录交换列表');

  // ---------- 4. 非参与方不得读取/操作他人交换单（e2 属于 u1/u2） ----------
  const t5 = await login('u5');
  step('u5 越权读取 e2 → 403');
  r = await get('/exchanges/e2', { token: t5 });
  assertStatus(r, 403, '非参与方读取交换单');
  assertCode(r, 'FORBIDDEN', '非参与方读取交换单');

  step('u5 越权对 e2 执行 agree → 403');
  r = await post('/exchanges/e2/actions', { action: 'agree' }, { token: t5 });
  assertStatus(r, 403, '非参与方操作交换单');
  assertCode(r, 'FORBIDDEN', '非参与方操作交换单');

  // ---------- 5. 幂等：同一 Idempotency-Key 两次 POST 只创建一个实体 ----------
  const t1 = await login('u1');
  const idemTitle = `E2E幂等物品${unique('idem')}`;
  const idemKey = unique('idem-key');
  const idemBody = {
    kind: 'item', title: idemTitle, category: '兴趣好物', condition: '全新',
    flaws: '', story: 'E2E 幂等测试', want: '', openToOther: true,
    timeSlot: '', campus: '东校区', surprise: false, art: { emoji: '🎁' },
  };
  step('相同 Idempotency-Key 连续两次 POST /items');
  r = await post('/items', idemBody, { token: t1, idempotencyKey: idemKey });
  const first = expectOk(r, '首次幂等创建');
  const idemId = first.item.id;
  r = await post('/items', idemBody, { token: t1, idempotencyKey: idemKey });
  assertStatus(r, 200, '幂等重放');
  assert.equal(r.headers.get('idempotency-replay'), 'true', '第二次应命中 Idempotency-Replay');
  assert.equal(expectOk(r, '重放响应').item.id, idemId, '重放应返回首次创建的同一实体');

  r = await get('/items?kind=item', { token: t1 });
  const mineData = expectOk(r, '我的物品列表');
  const mine = mineData.items || mineData.list || (Array.isArray(mineData) ? mineData : []);
  const sameCount = mine.filter((it) => it.title === idemTitle).length;
  assert.equal(sameCount, 1, '幂等键保护下同名物品应只创建 1 条');

  // ---------- 6. 隐私：C 端运行时响应扫描 ----------
  step('扫描全部 C 端关键响应，确认无真名/学号/邮箱泄露');
  const publicEndpoints = [
    '/feed?tab=recommend', '/feed?tab=items', '/feed?tab=wishes', '/feed?tab=stories',
    '/categories', '/themes', '/items/i1', '/items/w1',
  ];
  for (const ep of publicEndpoints) {
    const rr = await get(ep);
    assert.equal(rr.ok, true, `隐私扫描前置请求应成功：${ep}（${rr.status}）`);
    const leaks = findLeaks(rr.text, secrets, []);
    assert.deepEqual(leaks, [], `公开接口 ${ep} 泄露隐私：${leaks.join(', ')}`);
  }

  const authedEndpoints = [
    { ep: '/me' },
    { ep: '/exchanges' },
    { ep: '/memories' },
    { ep: '/notifications' },
    { ep: '/friends' },
    { ep: '/users/u3' },
    { ep: '/items?kind=item' },
  ];
  for (const cfg of authedEndpoints) {
    const rr = await get(cfg.ep, { token: t1 });
    assert.equal(rr.ok, true, `隐私扫描前置请求应成功：${cfg.ep}（${rr.status} ${rr.text.slice(0, 200)}）`);
    // /me 仅允许出现 u1 本人邮箱与已脱敏学号；完整真名在任何端点都不允许。
    const allow = cfg.ep === '/me' ? privacy.selfMeAllow('u1') : [];
    const leaks = findLeaks(rr.text, secrets, allow);
    assert.deepEqual(leaks, [], `登录态接口 ${cfg.ep} 泄露隐私：${leaks.join(', ')}`);
  }

  // ---------- 7. 隐私：实际交付的前端页面源码（public，排除 fixtures Mock） ----------
  step('扫描 public 页面源码（排除 fixtures）无隐私串');
  const publicDir = path.join(PROJECT_ROOT, 'public');
  const files = listTextFiles(publicDir);
  assert.ok(files.length >= 5, `应扫描到前端源码文件，实际 ${files.length} 个`);
  const sourceLeaks = [];
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    const leaks = findLeaks(content, secrets, []);
    if (leaks.length) sourceLeaks.push(`${path.relative(PROJECT_ROOT, f)} -> ${leaks.join(',')}`);
  }
  assert.deepEqual(sourceLeaks, [], `前端页面源码存在隐私泄露：\n${sourceLeaks.join('\n')}`);

  // 运行时取首页 HTML 再扫一次（确保服务实际吐出的入口文档干净）
  const home = await rawGet('/');
  assert.equal(home.status, 200);
  assert.deepEqual(findLeaks(home.text, secrets, []), [], '运行时首页 HTML 泄露隐私');

  console.log('  ✓ mcc-guard 全部断言通过');
  console.log(`    （目标服务：${BASE}；扫描前端文件 ${files.length} 个、隐私串 ${secrets.length} 条）`);
}
