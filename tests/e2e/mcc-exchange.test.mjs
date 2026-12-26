// E2E-4（交换闭环）+ E2E-5（状态机/越权）
// 发起交换 → 双方物品 reserved + 系统消息 + 通知；请求方 agree 必须 403；
// 机器人同意 → 双方确认（重复 confirm 幂等）→ 双方完成；计数/物品状态/时间线校验。
// 对应 docs/04 E2E-4 步骤 3-4、E2E-5 与 docs/03 §3.5。

import {
  assert,
  get,
  post,
  login,
  expectOk,
  assertStatus,
  assertCode,
  poll,
  step,
  unique,
  asExchange,
  asConversationDetail,
} from './helpers.mjs';

export const suite = 'E2E-4/5 交换状态机 / 机器人推进 / 越权';

async function createItem(token, overrides) {
  const suffix = unique('ex');
  const body = {
    kind: 'item',
    title: `E2E交换物品${suffix}`,
    category: '生活用品',
    condition: '9成新',
    flaws: 'E2E 轻微使用痕迹',
    story: 'E2E 交换闭环测试专用物品。',
    want: '等价交换',
    openToOther: true,
    timeSlot: '周末下午',
    campus: '东校区',
    surprise: false,
    art: { emoji: '🎁', from: '#DCEBE6', to: '#8FBFB2' },
    ...overrides,
  };
  const r = await post('/items', body, { token });
  const data = expectOk(r, `创建物品 ${body.title}`);
  assert.ok(data.item && data.item.id, '创建物品应返回 item.id');
  return data.item;
}

export default async function run(state) {
  const t1 = await login('u1');
  const t3 = await login('u3');

  // ---------- 0. 准备一对全新物品，避免与种子进行中交换(e2)冲突 ----------
  step('u3 发布目标物品 T，u1 发布出价物品 O');
  const target = await createItem(t3, { title: `E2E目标手作陶杯${unique('cup')}`, category: '生活用品', art: { emoji: '🏺' } });
  const offer = await createItem(t1, { title: `E2E出价针织围巾${unique('scarf')}`, category: '衣物鞋包', art: { emoji: '🧣' } });

  const fetchMe = async (tok, label) => {
    const d = expectOk(await get('/me', { token: tok }), label);
    return d.me || d;
  };
  const me1Before = await fetchMe(t1, 'u1 /me 前值');
  const me3Before = await fetchMe(t3, 'u3 /me 前值');
  const exCount1Before = me1Before.exchangeCount || 0;
  const exCount3Before = me3Before.exchangeCount || 0;

  // ---------- 1. 以目标物品建立会话 ----------
  step('u1 就 T 与 u3 建立会话');
  let r = await post('/conversations', { itemId: target.id }, { token: t1 });
  const cdata = expectOk(r, '交换会话');
  const cid = (cdata.conversation && cdata.conversation.id) || cdata.id;
  assert.ok(cid, '会话 id 缺失');

  // ---------- 2. 发起交换 ----------
  step('POST /exchanges 创建 requested 交换单');
  r = await post(
    '/exchanges',
    {
      conversationId: cid,
      itemId: target.id,
      offerItemId: offer.id,
      meetTime: '周日 10:00',
      meetPlace: '东校区南门咖啡馆',
    },
    { token: t1 }
  );
  let ex = asExchange(expectOk(r, '创建交换单'));
  const eid = ex.id;
  assert.ok(eid, '交换单缺少 id');
  assert.equal(ex.status, 'requested', '新建交换初始状态应为 requested');
  assert.equal((ex.requester || {}).id, 'u1', 'requester 应为 u1');
  assert.equal((ex.responder || {}).id, 'u3', 'responder 应为 u3');
  assert.equal(ex.mineItemId, offer.id, 'mineItemId 应为请求方出价 O');
  assert.equal(ex.theirsItemId, target.id, 'theirsItemId 应为目标 T（契约 ExchangeView 字段）');
  assert.ok(Array.isArray(ex.actions), 'ExchangeView 应包含可执行动作 actions');
  assert.ok(Array.isArray(ex.timeline) && ex.timeline.length >= 1, 'timeline 应至少有创建记录');

  // ---------- 3. 双方物品被预留 ----------
  step('T 与 O 状态变为 reserved（交换中）');
  await poll(async () => {
    const a = expectOk(await get(`/items/${target.id}`, { token: t1 }), 'T 详情').item;
    const b = expectOk(await get(`/items/${offer.id}`, { token: t1 }), 'O 详情').item;
    return a.status === 'reserved' && b.status === 'reserved';
  }, { timeout: 3000, interval: 300, label: '物品预留' });

  // ---------- 4. 会话出现系统消息，u3 收到交换通知 ----------
  step('会话包含交换系统消息，u3 收到 exchange 通知');
  await poll(async () => {
    const cd = asConversationDetail(expectOk(await get(`/conversations/${cid}`, { token: t1 }), '会话详情'));
    const sys = (cd.messages || []).some((m) => m.type === 'system');
    const nr = await get('/notifications', { token: t3 });
    const list = expectOk(nr, 'u3 通知').list || [];
    const note = list.some((n) => n.type === 'exchange' && (n.link?.id === eid || n.link?.exchangeId === eid));
    return sys && note;
  }, { timeout: 4000, interval: 400, label: '系统消息与交换通知' });

  // ---------- 5. 越权：请求方 u1 不能替响应方 agree（必须 403） ----------
  step('越权：requester(u1) 调用 agree → 403 FORBIDDEN');
  r = await post(`/exchanges/${eid}/actions`, { action: 'agree' }, { token: t1 });
  assertStatus(r, 403, '请求方 agree');
  assertCode(r, 'FORBIDDEN', '请求方 agree');

  // ---------- 6. 机器人（响应方 u3）在 ~3.2s 内 agree ----------
  step('轮询交换单，等待机器人 agree → agreed（上限 8s）');
  ex = await poll(async () => {
    const rr = await get(`/exchanges/${eid}`, { token: t1 });
    const view = asExchange(expectOk(rr, '查询交换单'));
    return view.status === 'agreed' ? view : null;
  }, { timeout: 8000, interval: 500, label: '机器人同意交换' });
  assert.ok((ex.agreedBy || []).includes('u3'), 'agreedBy 应包含响应方 u3');

  // ---------- 7. u1 确认；同一幂等键重复 confirm 只生效一次并回放 ----------
  step('u1 confirm（带固定幂等键），重复请求命中 Idempotency-Replay');
  const confirmKey = unique('confirm-key');
  r = await post(`/exchanges/${eid}/actions`, { action: 'confirm' }, { token: t1, idempotencyKey: confirmKey });
  let confirmedView = asExchange(expectOk(r, 'u1 confirm'));
  assert.ok((confirmedView.confirmedBy || []).includes('u1'), 'confirmedBy 应包含 u1');

  r = await post(`/exchanges/${eid}/actions`, { action: 'confirm' }, { token: t1, idempotencyKey: confirmKey });
  assertStatus(r, 200, '幂等重放 confirm');
  assert.equal(r.headers.get('idempotency-replay'), 'true', '相同 Idempotency-Key 应返回 Idempotency-Replay: true');
  confirmedView = asExchange(r.data);
  assert.equal(
    (confirmedView.confirmedBy || []).filter((x) => x === 'u1').length,
    1,
    '幂等重放不得重复追加 confirmedBy'
  );

  // ---------- 8. 机器人 u3 确认 → confirmed ----------
  step('轮询等待双方确认完成 → confirmed');
  ex = await poll(async () => {
    const rr = await get(`/exchanges/${eid}`, { token: t1 });
    const view = asExchange(expectOk(rr, '查询确认状态'));
    return view.status === 'confirmed' ? view : null;
  }, { timeout: 8000, interval: 500, label: '机器人确认交换' });
  assert.ok((ex.confirmedBy || []).includes('u1') && (ex.confirmedBy || []).includes('u3'), '双方都应在 confirmedBy 中');

  // ---------- 9. u1 完成 → 机器人 u3 完成 → completed ----------
  step('u1 complete，随后机器人完成 → completed');
  r = await post(`/exchanges/${eid}/actions`, { action: 'complete' }, { token: t1 });
  let completedView = asExchange(expectOk(r, 'u1 complete'));
  assert.ok((completedView.completedBy || []).includes('u1'), 'completedBy 应包含 u1');

  ex = await poll(async () => {
    const rr = await get(`/exchanges/${eid}`, { token: t1 });
    const view = asExchange(expectOk(rr, '查询完成状态'));
    return view.status === 'completed' ? view : null;
  }, { timeout: 8000, interval: 500, label: '双方完成交换' });
  assert.ok(ex.completedAt, 'completed 交换单应写入 completedAt');
  assert.ok((ex.completedBy || []).includes('u1') && (ex.completedBy || []).includes('u3'), 'completedBy 应包含双方');

  // ---------- 10. 完成后再次 complete → 409 状态冲突 ----------
  step('已完成交换单再次 complete → 409 CONFLICT_STATE');
  r = await post(`/exchanges/${eid}/actions`, { action: 'complete' }, { token: t1 });
  assertStatus(r, 409, '终态重复 complete');
  assertCode(r, 'CONFLICT_STATE', '终态重复 complete');

  // ---------- 11. 物品变为 exchanged，双方交换计数 +1 ----------
  step('T/O 状态变为 exchanged，双方 exchangeCount 各 +1');
  const tItem = expectOk(await get(`/items/${target.id}`, { token: t1 }), 'T 终态').item;
  const oItem = expectOk(await get(`/items/${offer.id}`, { token: t1 }), 'O 终态').item;
  assert.equal(tItem.status, 'exchanged', '目标物品完成后应为 exchanged');
  assert.equal(oItem.status, 'exchanged', '出价物品完成后应为 exchanged');

  const me1After = await fetchMe(t1, 'u1 /me 后值');
  const me3After = await fetchMe(t3, 'u3 /me 后值');
  assert.equal(me1After.exchangeCount, exCount1Before + 1, 'u1 exchangeCount 应 +1');
  assert.equal(me3After.exchangeCount, exCount3Before + 1, 'u3 exchangeCount 应 +1');

  // ---------- 12. 时间线与反馈动作 ----------
  step('时间线包含关键节点，completed 后开放 feedback 动作');
  r = await get(`/exchanges/${eid}`, { token: t1 });
  ex = asExchange(expectOk(r, '最终交换单'));
  assert.ok(ex.timeline.length >= 4, `时间线应覆盖创建/同意/确认/完成，实际 ${ex.timeline.length} 条`);
  for (const node of ex.timeline) {
    assert.ok(node.at && node.text, '时间线节点应包含 at/text');
  }
  assert.ok(
    ex.canFeedback === true || (Array.isArray(ex.actions) && ex.actions.includes('feedback')),
    'completed 交换单应允许反馈（canFeedback 或 actions.feedback）'
  );

  // 供 mcc-thanks 复用
  if (state) {
    state.completedExchangeId = eid;
    state.thanksContext = { exchangeId: eid, targetId: target.id, offerId: offer.id };
  }

  console.log(`  ✓ mcc-exchange 全部断言通过（exchangeId=${eid}）`);
}
