// E2E-4（聊天部分）· 会话复用、文字/报价卡/约定卡、演示机器人 5s 内回复、未读数与免打扰
// 对应 docs/04 E2E-4 步骤 1-2 与 docs/03 §3.4。

import {
  assert,
  get,
  post,
  login,
  expectOk,
  assertStatus,
  poll,
  step,
  conversationIdOf,
  asConversationDetail,
} from './helpers.mjs';

export const suite = 'E2E-4 会话 / 三类消息 / 机器人 / 未读';

function senderOf(m) {
  return m.senderId || m.userId || (m.sender && m.sender.id) || (m.user && m.user.id) || null;
}

export default async function run() {
  const t1 = await login('u1');
  const t3 = await login('u3');

  // ---------- 1. 以种子物品 i1（u3 的《小王子》）进入会话 ----------
  step('u1 就 i1 发起会话，对方为 u3');
  let r = await post('/conversations', { itemId: 'i1' }, { token: t1 });
  let detail = expectOk(r, '创建会话');
  const cid = conversationIdOf(detail);
  assert.ok(cid, '会话响应缺少 id');
  let norm = asConversationDetail(detail);
  const otherId = (norm.other && norm.other.id) || (norm.conversation && norm.conversation.user && norm.conversation.user.id);
  assert.equal(otherId, 'u3', '会话对方应为物品 i1 的物主 u3');
  const itemId = (norm.item && norm.item.id) || (norm.conversation && norm.conversation.item && norm.conversation.item.id);
  assert.equal(itemId, 'i1', '会话应关联物品 i1');

  // ---------- 2. 重复进入复用同一会话 ----------
  step('再次 POST /conversations 复用同一 cid');
  r = await post('/conversations', { itemId: 'i1' }, { token: t1 });
  assert.equal(conversationIdOf(expectOk(r, '复用会话')), cid, '同人物同物品的会话必须复用');

  // ---------- 3. 文字消息 ----------
  step('发送文字消息');
  r = await post(`/conversations/${cid}/messages`, { type: 'text', text: '你好，我很喜欢这本《小王子》，请问周末方便交换吗？' }, { token: t1 });
  let msg = expectOk(r, '文字消息').message;
  assert.ok(msg && msg.id, '文字消息应返回 message.id');
  assert.equal(msg.type, 'text');
  assert.equal(senderOf(msg), 'u1', '消息发送者应为 u1');
  assert.ok(msg.createdAt, '消息应包含 createdAt');

  // ---------- 4. 报价卡（快照 i7） ----------
  step('发送报价卡 offer（i7 米白围巾）');
  r = await post(
    `/conversations/${cid}/messages`,
    { type: 'offer', itemId: 'i7', note: '我可以用这条米白针织围巾换这本书，九成新。' },
    { token: t1 }
  );
  msg = expectOk(r, '报价卡消息').message;
  assert.equal(msg.type, 'offer');
  const offerPayload = msg.payload || msg.offer || {};
  assert.equal(offerPayload.itemId || offerPayload.id, 'i7', '报价卡应快照 i7');
  assert.ok(offerPayload.title || (offerPayload.item && offerPayload.item.title), '报价卡应包含物品标题快照');

  // ---------- 5. 约定卡 ----------
  step('发送约定卡 meet');
  r = await post(
    `/conversations/${cid}/messages`,
    { type: 'meet', time: '周六下午 3 点', place: '东校区图书馆一楼咖啡角' },
    { token: t1 }
  );
  msg = expectOk(r, '约定卡消息').message;
  assert.equal(msg.type, 'meet');
  const meetPayload = msg.payload || msg.meet || {};
  assert.ok((meetPayload.time || '').includes('周六'), '约定卡应包含时间');
  assert.ok((meetPayload.place || '').includes('咖啡角'), '约定卡应包含地点');

  // ---------- 6. 机器人在 8s（契约 2.6–4.8s）内以对方身份回复 ----------
  step('轮询会话详情，等待机器人（u3）回复（上限 8s）');
  const before = (await get(`/conversations/${cid}`, { token: t1 })).data;
  const beforeMessages = (asConversationDetail(before).messages) || [];
  const botReply = await poll(async () => {
    const rr = await get(`/conversations/${cid}`, { token: t1 });
    const d = asConversationDetail(expectOk(rr, '轮询会话'));
    const msgs = d.messages || [];
    return msgs.find((m) => senderOf(m) === 'u3' && m.type !== 'system' && m.text);
  }, { timeout: 8000, interval: 500, label: '演示机器人回复' });
  assert.ok(botReply.text.length > 0, '机器人回复文本不应为空');

  // ---------- 7. 未读数：u3 未读 u1 的消息，打开后清零 ----------
  // 注意：为避免实现层在“机器人代 u3 发言”时顺手更新 readBy.u3 造成歧义，
  // 在机器人回复之后由 u1 再补发一条消息，立即检查 u3 未读（距下次机器人回复还有 >2s 窗口）。
  step('机器人回复后 u1 再发一条文字，u3 未读数 >=1');
  r = await post(
    `/conversations/${cid}/messages`,
    { type: 'text', text: '好的，另外想确认一下书内页有没有划线笔记？' },
    { token: t1 }
  );
  expectOk(r, 'u1 补发文字消息');

  step('u3 会话列表存在未读，打开会话后清零');
  r = await get('/conversations', { token: t3 });
  let summary = (expectOk(r, 'u3 会话列表').conversations || []).find((c) => c.id === cid);
  assert.ok(summary, 'u3 的会话列表应包含该会话');
  assert.ok(summary.unread >= 1, `u3 应有未读消息（>=1），实际 ${summary.unread}`);

  r = await get(`/conversations/${cid}`, { token: t3 }); // 详情接口会标记已读
  expectOk(r, 'u3 打开会话');
  r = await post(`/conversations/${cid}/read`, {}, { token: t3 });
  expectOk(r, '显式标记已读');
  r = await get('/conversations', { token: t3 });
  summary = (expectOk(r, '已读后会话列表').conversations || []).find((c) => c.id === cid);
  assert.equal(summary.unread, 0, 'u3 打开并标记已读后 unread 应为 0');

  // ---------- 8. 免打扰切换 ----------
  step('u1 开启/关闭免打扰');
  r = await post(`/conversations/${cid}/mute`, { muted: true }, { token: t1 });
  let mute = expectOk(r, '开启免打扰');
  assert.equal(mute.muted, true, 'mute 响应应为 muted=true');
  r = await get('/conversations', { token: t1 });
  summary = (expectOk(r, '免打扰列表').conversations || []).find((c) => c.id === cid);
  assert.equal(summary.muted, true, '会话摘要应反映 muted=true');
  r = await post(`/conversations/${cid}/mute`, { muted: false }, { token: t1 });
  assert.equal(expectOk(r, '关闭免打扰').muted, false);

  console.log('  ✓ mcc-chat 全部断言通过');
}
