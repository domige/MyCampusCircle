// E2E-7 · 管理端：错误口令、总览结构、学生认证通过、内容下架、举报处置、异常交换取消
// 对应 docs/04 E2E-7 与 docs/03 §3.7（管理端 API）。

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
  poll,
  asExchange,
  unique,
} from './helpers.mjs';

export const suite = 'E2E-7 管理后台审核 / 下架 / 举报 / 异常';

export default async function run() {
  // ---------- 1. 错误口令与无令牌 ----------
  step('管理端错误口令 → 401');
  let r = await post('/admin/login', { password: 'wrong-password-e2e' });
  assertStatus(r, 401, '错误管理口令');
  assertCode(r, 'UNAUTHENTICATED', '错误管理口令');

  step('无 x-mcc-admin 访问 overview → 401');
  r = await get('/admin/overview');
  assertStatus(r, 401, '无令牌管理端');
  assertCode(r, 'UNAUTHENTICATED', '无令牌管理端');

  const at = await adminLogin();

  // ---------- 2. 总览结构 ----------
  step('GET /admin/overview 返回北极星/队列/总量/漏斗/序列');
  r = await get('/admin/overview', { adminToken: at });
  const ovWrap = expectOk(r, '管理总览');
  const ov = ovWrap.overview || ovWrap;
  assert.ok(ov.northStar && typeof ov.northStar.value === 'number', 'northStar.value 应为数字');
  assert.ok(ov.northStar.label, 'northStar.label 不应为空');
  assert.ok(ov.queue, 'overview 应包含 queue');
  for (const k of ['verifications', 'items', 'reports', 'abnormal']) {
    assert.ok(typeof ov.queue[k] === 'number', `queue.${k} 应为数字`);
  }
  assert.ok(ov.totals && typeof ov.totals.users === 'number', 'totals.users 应为数字');
  assert.ok(typeof ov.totals.exchanges === 'number', 'totals.exchanges 应为数字');
  assert.ok(Array.isArray(ov.series), 'series 应为数组');
  assert.ok(Array.isArray(ov.funnel), 'funnel 应为数组');

  // ---------- 3. 学生认证：通过 u8 ----------
  step('待认证队列包含 u8，审核通过');
  r = await get('/admin/verifications?status=pending', { adminToken: at });
  let list = expectOk(r, '待认证列表').list || [];
  const u8row = list.find((x) => x.userId === 'u8' || x.id === 'u8');
  assert.ok(u8row, 'u8（罗一）应在待认证队列');
  assert.ok(u8row.realName || (u8row.verification && u8row.verification.realName), '管理端审核行可查看真名');

  r = await post('/admin/verifications/u8/review', { approve: true, reason: 'E2E 材料齐全' }, { adminToken: at });
  expectOk(r, '通过 u8');

  r = await get('/admin/verifications?status=verified', { adminToken: at });
  list = expectOk(r, '已认证列表').list || [];
  assert.ok(list.some((x) => x.userId === 'u8' || x.id === 'u8'), 'u8 应出现在已认证列表');

  const t8 = await login('u8', { force: true });
  const me8 = expectOk(await get('/me', { token: t8 }), 'u8 /me');
  const u8me = me8.me || me8;
  assert.equal(u8me.verified, true, '审核通过后 u8 verified=true');

  // ---------- 4. 内容下架：新建物品 → hide → C 端 404 且广场不可见 ----------
  const t1 = await login('u1');
  const hideTitle = `E2E待下架物品${unique('hide')}`;
  r = await post('/items', {
    kind: 'item', title: hideTitle, category: '运动户外', condition: '8成新',
    story: 'E2E 下架演练物品', campus: '北校区', art: { emoji: '⚽' }, openToOther: true,
  }, { token: t1 });
  const hideId = expectOk(r, '创建待下架物品').item.id;

  step(`管理员下架物品 ${hideId}`);
  r = await post(`/admin/items/${hideId}/review`, { action: 'hide', reason: 'E2E 违规下架演练' }, { adminToken: at });
  const reviewResp = expectOk(r, '下架物品');
  assert.equal(reviewResp.review, 'hidden', '下架后 review 应为 hidden');

  r = await get(`/items/${hideId}`);
  assertStatus(r, 404, '被下架物品 C 端详情');
  assertCode(r, 'NOT_FOUND', '被下架物品 C 端详情');

  r = await get('/feed?tab=items&q=' + encodeURIComponent(hideTitle), { token: t1 });
  const entries = expectOk(r, '下架后广场搜索').entries || [];
  assert.ok(!entries.some((e) => (e.data || e).id === hideId), '被下架物品不得出现在广场');

  // ---------- 5. 举报处置：新建物品 → 举报 → 后台 hideItem ----------
  const t3 = await login('u3');
  const reportTitle = `E2E被举报物品${unique('rep')}`;
  r = await post('/items', {
    kind: 'item', title: reportTitle, category: '兴趣好物', condition: '全新',
    story: 'E2E 举报处置演练', campus: '东校区', art: { emoji: '🎨' }, openToOther: true,
  }, { token: t3 });
  const reportItemId = expectOk(r, '创建被举报物品').item.id;

  step('u1 提交举报');
  r = await post('/reports', {
    targetType: 'item', targetId: reportItemId, reason: '描述不符', detail: 'E2E：实物与描述严重不符。',
  }, { token: t1 });
  const report = expectOk(r, '提交举报').report;
  const rid = report && report.id;
  assert.ok(rid, '举报应返回 report.id');

  r = await get('/admin/reports?status=open', { adminToken: at });
  const openReports = expectOk(r, '待处理举报').list || [];
  assert.ok(openReports.some((x) => x.id === rid), '新举报应出现在 open 队列');
  // 种子举报 r1/r2 也应在队列中（队列完整性）
  assert.ok(openReports.some((x) => x.id === 'r2'), '种子 open 举报 r2（物品 i10）应在队列');

  step(`管理员处置举报 ${rid}（hideItem）`);
  r = await post(`/admin/reports/${rid}/resolve`, { resolution: 'E2E 核实违规，下架物品', action: 'hideItem' }, { adminToken: at });
  expectOk(r, '处置举报');

  r = await get('/admin/reports?status=resolved', { adminToken: at });
  const resolved = expectOk(r, '已处置举报').list || [];
  const done = resolved.find((x) => x.id === rid);
  assert.ok(done, '举报应进入 resolved 列表');
  assert.equal(done.status, 'resolved');
  assert.ok(done.resolution, '处置应记录 resolution');

  r = await get(`/items/${reportItemId}`);
  assertStatus(r, 404, '举报处置 hideItem 后物品不可见');

  // ---------- 6. 异常交换 e3：后台取消，物品回 available ----------
  step('异常交换队列包含 e3，后台执行 cancel');
  r = await get('/admin/exchanges?status=abnormal', { adminToken: at });
  const abnormalData = expectOk(r, '异常交换列表');
  const abnormal = abnormalData.list || abnormalData.exchanges || [];
  assert.ok(abnormal.some((x) => x.id === 'e3'), '种子异常交换 e3 应在 abnormal 队列');

  r = await post('/admin/exchanges/e3/resolve', { action: 'cancel', resolution: 'E2E 平台介入取消异常单' }, { adminToken: at });
  expectOk(r, '取消异常交换 e3');

  r = await get('/admin/exchanges?status=all', { adminToken: at });
  const allData = expectOk(r, '全部交换');
  const allEx = allData.list || allData.exchanges || [];
  const e3 = allEx.find((x) => x.id === 'e3');
  assert.ok(e3, '全部交换列表应包含 e3');
  assert.equal(e3.status, 'cancelled', 'e3 处置后应为 cancelled');

  r = await get('/items/i14');
  const i14 = expectOk(r, 'e3 关联物品 i14').item;
  assert.equal(i14.status, 'available', '取消异常交换后物品应回到 available');

  // ---------- 7. C 端上报异常 → 后台异常队列可见 → 后台取消（独立新单，不动种子 e2） ----------
  const targetItem = (expectOk(await post('/items', {
    kind: 'item', title: `E2E异常源目标${unique('t')}`, category: '生活用品', condition: '9成新',
    story: 'E2E 异常上报演练目标', campus: '东校区', art: { emoji: '🫖' }, openToOther: true,
  }, { token: t3 }), '异常源目标物品')).item;
  const offerItem = (expectOk(await post('/items', {
    kind: 'item', title: `E2E异常源出价${unique('o')}`, category: '衣物鞋包', condition: '9成新',
    story: 'E2E 异常上报演练出价', campus: '东校区', art: { emoji: '🧤' }, openToOther: true,
  }, { token: t1 }), '异常源出价物品')).item;

  step('C 端创建独立交换单并等待 agreed，随后 reportAbnormal');
  const cid2 = expectOk(await post('/conversations', { itemId: targetItem.id }, { token: t1 }), '异常源会话');
  const convId2 = (cid2.conversation && cid2.conversation.id) || cid2.id;
  const ex2 = asExchange(expectOk(await post('/exchanges', {
    conversationId: convId2, itemId: targetItem.id, offerItemId: offerItem.id,
    meetTime: '周六 15:00', meetPlace: '东校区食堂门口',
  }, { token: t1 }), '异常源交换单'));
  const ex2Id = ex2.id;

  await poll(async () => {
    const rr = await get(`/exchanges/${ex2Id}`, { token: t1 });
    const v = asExchange(expectOk(rr, '轮询 agreed'));
    return v.status === 'agreed' ? v : null;
  }, { timeout: 8000, interval: 500, label: '异常源交换单 agreed' });

  let rAb = await post(`/exchanges/${ex2Id}/actions`, { action: 'reportAbnormal', reason: 'E2E 对方未按约定时间到场' }, { token: t1 });
  const abView = asExchange(expectOk(rAb, 'C 端上报异常'));
  assert.equal(abView.status, 'abnormal', 'reportAbnormal 后交换状态应为 abnormal');

  r = await get('/admin/exchanges?status=abnormal', { adminToken: at });
  const abList = expectOk(r, '上报后异常队列').list || [];
  assert.ok(abList.some((x) => x.id === ex2Id), 'C 端上报的异常交换应出现在后台异常队列');

  r = await post(`/admin/exchanges/${ex2Id}/resolve`, { action: 'cancel', resolution: 'E2E 核实异常属实，取消' }, { adminToken: at });
  expectOk(r, '后台取消上报的异常单');

  // ---------- 8. E2E-7.4 拉黑后无法再发消息（403 BLOCKED） ----------
  const t5 = await login('u5'); // u5 已在 mcc-auth 完成认证
  step('u5 与 u1（i7 物主）建立会话 → u1 拉黑 u5 → u5 发消息返回 BLOCKED');
  const cd = expectOk(await post('/conversations', { itemId: 'i7' }, { token: t5 }), 'u5 对 i7 建立会话');
  const cid3 = (cd.conversation && cd.conversation.id) || cd.id;
  assert.ok(cid3, '会话应创建成功');

  r = await post('/me/block', { targetId: 'u5', blocked: true }, { token: t1 });
  expectOk(r, 'u1 拉黑 u5');

  try {
    r = await post(`/conversations/${cid3}/messages`, { type: 'text', text: 'E2E：拉黑后这条消息不应发送成功' }, { token: t5 });
    assertStatus(r, 403, '被拉黑后发消息');
    assertCode(r, 'BLOCKED', '被拉黑后发消息');
  } finally {
    // 解除拉黑，保持后续用例数据干净
    await post('/me/block', { targetId: 'u5', blocked: false }, { token: t1 });
  }

  console.log('  ✓ mcc-admin 全部断言通过');
}
