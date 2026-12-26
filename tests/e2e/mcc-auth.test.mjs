// E2E-1 · 认证门槛、学生认证流程与 C 端隐私（对应 docs/04 验收 E2E-1）
// 覆盖：未登录 401；未认证(u5) 发布/聊天被 NEED_VERIFY 拦截；
//       认证提交 → 管理端通过 → 权限恢复；真名/学号/邮箱不出现在 C 端响应。

import {
  assert,
  get,
  post,
  login,
  adminLogin,
  expectOk,
  assertStatus,
  assertCode,
  step,
  loadPrivacySets,
  findLeaks,
  unique,
} from './helpers.mjs';

export const suite = 'E2E-1 认证门槛 / 学生认证 / 隐私';

export default async function run() {
  // ---------- 1. 未登录访问受保护接口必须 401 ----------
  step('未登录 GET /me → 401 UNAUTHENTICATED');
  let r = await get('/me');
  assertStatus(r, 401, '未登录 /me');
  assertCode(r, 'UNAUTHENTICATED', '未登录 /me');

  r = await post('/items', { kind: 'item', title: 'x' });
  assertStatus(r, 401, '未登录 POST /items');
  assertCode(r, 'UNAUTHENTICATED', '未登录 POST /items');

  // ---------- 2. 演示账号清单（公开） ----------
  step('GET /auth/demo-accounts 包含 8 个种子账号且标注认证状态');
  r = await get('/auth/demo-accounts');
  const demo = expectOk(r, '演示账号清单');
  assert.ok(Array.isArray(demo.accounts), 'demo-accounts.data.accounts 必须是数组');
  const u5demo = demo.accounts.find((a) => a.id === 'u5');
  assert.ok(u5demo, '演示账号中应包含待认证账号 u5（何知）');
  assert.equal(
    u5demo.verificationStatus || (u5demo.verification && u5demo.verification.status),
    'pending',
    'u5 种子状态应为 pending（未完成学生认证）'
  );

  // ---------- 3. u5 登录，初始为待认证 ----------
  step('u5 登录，/me 显示 verification.status=pending');
  const t5 = await login('u5', { force: true });
  r = await get('/me', { token: t5 });
  const me5 = expectOk(r, 'u5 /me').me || r.data;
  assert.equal(me5.id, 'u5');
  assert.equal(me5.verified, false, 'u5 初始 verified 应为 false');
  assert.equal(
    (me5.verification && me5.verification.status) || me5.verificationStatus,
    'pending',
    'u5 认证状态应为 pending'
  );

  // ---------- 4. 未认证用户可以浏览（P 类公开接口） ----------
  step('未认证 u5 可浏览广场与物品详情');
  r = await get('/feed?tab=recommend', { token: t5 });
  const feed = expectOk(r, 'u5 浏览广场');
  assert.ok(Array.isArray(feed.entries), 'feed.entries 必须是数组');
  r = await get('/items/i1', { token: t5 });
  const detail = expectOk(r, 'u5 查看 i1');
  const i1 = detail.item || detail;
  assert.equal(i1.id, 'i1');

  // ---------- 5. 未认证用户发布 / 发起聊天被 NEED_VERIFY 拦截（403） ----------
  step('u5 发布物品 → 403 NEED_VERIFY');
  r = await post(
    '/items',
    {
      kind: 'item',
      title: `E2E未认证发布${unique('u5')}`,
      category: '书籍教材',
      condition: '9成新',
      story: '应被认证门槛拦截',
      campus: '东校区',
      art: { emoji: '📕' },
    },
    { token: t5 }
  );
  assertStatus(r, 403, '未认证发布');
  assertCode(r, 'NEED_VERIFY', '未认证发布');

  step('u5 发起会话 → 403 NEED_VERIFY');
  r = await post('/conversations', { itemId: 'i1' }, { token: t5 });
  assertStatus(r, 403, '未认证发起会话');
  assertCode(r, 'NEED_VERIFY', '未认证发起会话');

  // ---------- 6. 认证邮箱必须是 .edu.cn ----------
  step('非 .edu.cn 邮箱提交认证 → 400 VALIDATION');
  r = await post(
    '/verification',
    { email: 'hezhi@example.com', material: '学生证照片.jpg', note: 'E2E 负面用例' },
    { token: t5 }
  );
  assertStatus(r, 400, '非法教育邮箱');
  assertCode(r, 'VALIDATION', '非法教育邮箱');

  step('缺少认证材料 → 400 VALIDATION');
  r = await post('/verification', { email: 'hezhi@nanshan.edu.cn' }, { token: t5 });
  assertStatus(r, 400, '缺少材料');
  assertCode(r, 'VALIDATION', '缺少材料');

  // ---------- 7. 合法提交后进入 pending ----------
  step('u5 提交合法认证材料 → pending');
  r = await post(
    '/verification',
    { email: 'hezhi@nanshan.edu.cn', material: 'u5-student-card.jpg', note: 'E2E 自动认证流程' },
    { token: t5 }
  );
  expectOk(r, '提交认证');
  r = await get('/me', { token: t5 });
  const mePending = (expectOk(r, '提交后 /me').me) || r.data;
  assert.equal(
    (mePending.verification && mePending.verification.status) || mePending.verificationStatus,
    'pending',
    '提交后认证状态应为 pending'
  );

  // ---------- 8. 错误管理口令 401，正确口令登录 ----------
  step('错误管理口令 → 401');
  r = await post('/admin/login', { password: 'definitely-wrong-password' });
  assertStatus(r, 401, '错误管理口令');
  assertCode(r, 'UNAUTHENTICATED', '错误管理口令');

  const at = await adminLogin();
  assert.ok(at, '管理端 token 不应为空');

  // ---------- 9. 管理端审核通过 u5 ----------
  step('管理端待认证队列包含 u5，并审核通过');
  r = await get('/admin/verifications?status=pending', { adminToken: at });
  const vq = expectOk(r, '待认证队列');
  assert.ok(Array.isArray(vq.list), 'admin verifications.list 必须是数组');
  const row = vq.list.find((x) => x.userId === 'u5' || x.id === 'u5');
  assert.ok(row, '待认证队列应包含 u5');
  // 管理端允许看到真名/学号（仅此端点）
  assert.ok(row.realName || (row.verification && row.verification.realName), '管理端审核行应包含 realName');

  r = await post('/admin/verifications/u5/review', { approve: true, reason: 'E2E 审核通过' }, { adminToken: at });
  expectOk(r, '审核通过 u5');

  // ---------- 10. 审核后 /me 恢复权限 ----------
  step('审核通过后 u5 变为 verified，有效期写入');
  r = await get('/me', { token: t5 });
  const meOk = expectOk(r, '通过后 /me').me || r.data;
  assert.equal(meOk.verified, true, '审核通过后 verified 应为 true');
  assert.equal(
    (meOk.verification && meOk.verification.status) || meOk.verificationStatus,
    'verified',
    '认证状态应为 verified'
  );
  assert.ok(meOk.validUntil, 'verified 用户应写入 validUntil（有效期一年）');

  step('u5 恢复发布权限：发布一个普通物品成功且直接 approved');
  const title = `E2E认证恢复物品${unique('ok')}`;
  r = await post(
    '/items',
    {
      kind: 'item',
      title,
      category: '书籍教材',
      condition: '9成新',
      flaws: '无明显破损',
      story: '认证通过后发布，用于验证权限恢复。',
      want: '交换笔记本',
      openToOther: true,
      timeSlot: '周末',
      campus: '东校区',
      surprise: false,
      art: { emoji: '📘', from: '#DCEBE6', to: '#A9D2C7' },
    },
    { token: t5 }
  );
  const created = expectOk(r, 'u5 恢复发布');
  assert.ok(created.item && created.item.id, '发布响应应包含 item.id');
  assert.equal(created.item.status, 'available');
  assert.ok(
    created.item.review === 'approved' || created.review === 'approved',
    '正常内容审核状态应为 approved'
  );

  // ---------- 11. C 端隐私：真名/学号/邮箱不泄露 ----------
  step('隐私：/users/u1 与公开物品详情不含 u1 真名/学号/邮箱');
  const privacy = await loadPrivacySets();
  r = await get('/users/u1', { token: t5 });
  const userText = r.text;
  assert.deepEqual(findLeaks(userText, privacy.all, []), [], 'GET /users/u1 响应不得包含真名/学号/邮箱');
  const pubUser = r.data && (r.data.user || r.data);
  assert.ok(!('realName' in pubUser), 'PublicUser 不得包含 realName 字段');
  assert.ok(!('studentNo' in pubUser), 'PublicUser 不得包含 studentNo 字段');
  assert.ok(!('email' in pubUser), 'PublicUser 不得包含 email 字段');

  r = await get('/items/i1');
  assert.deepEqual(findLeaks(r.text, privacy.all, []), [], '公开物品详情 /items/i1 不得泄露隐私');

  step('隐私：本人 /me 仅返回脱敏真名/学号，且不回显完整真名');
  const t1 = await login('u1');
  r = await get('/me', { token: t1 });
  const meText = r.text;
  // /me 允许出现本人邮箱与（已脱敏的）学号，但绝不能出现完整真名「林嘉禾」
  assert.ok(!meText.includes('林嘉禾'), '/me 不得包含完整真名');
  assert.ok(r.data.me && r.data.me.realNameMasked, '/me 应提供 realNameMasked（如 林**）');
  assert.ok(
    meText.includes('linxiaoman@nanshan.edu.cn') || !(r.data.me && r.data.me.email),
    '/me 可返回本人邮箱；若返回必须是本人邮箱'
  );
  // /me 只允许出现 u1 本人邮箱与本人脱敏学号；完整真名与他人隐私一律不得出现
  assert.deepEqual(
    findLeaks(meText, privacy.all, privacy.selfMeAllow('u1')),
    [],
    '/me 不得包含完整真名或他人/未脱敏隐私'
  );

  console.log('  ✓ mcc-auth 全部断言通过');
}
