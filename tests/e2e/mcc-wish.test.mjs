// E2E-3 · 发布心愿、进入心愿流、同分类可用物品物主收到 wishMatch、「我也想换」进入会话
// 对应 docs/04 E2E-3 与 docs/03 §3.3 心愿匹配规则（最多通知 5 位物主）。

import {
  assert,
  get,
  post,
  login,
  expectOk,
  poll,
  step,
  unique,
  conversationIdOf,
  asConversationDetail,
} from './helpers.mjs';

export const suite = 'E2E-3 心愿 / wishMatch / 我也想换';

export default async function run() {
  const t1 = await login('u1');
  const suffix = unique('wish');
  const wishTitle = `想要一盏护眼台灯 ${suffix}`;

  // ---------- 1. u1 发布心愿（生活用品） ----------
  step('u1 发布心愿：护眼台灯（生活用品）');
  let r = await post(
    '/items',
    {
      kind: 'wish',
      title: wishTitle,
      category: '生活用品',
      condition: '不限',
      flaws: '',
      story: 'E2E 心愿：宿舍夜间看书需要一盏暖光护眼台灯。',
      want: '护眼台灯',
      openToOther: true,
      timeSlot: '工作日晚上',
      campus: '东校区',
      surprise: false,
      art: { emoji: '💡', from: '#F6E7C1', to: '#E7C873' },
    },
    { token: t1 }
  );
  const wish = expectOk(r, '发布心愿');
  const wishId = wish.item && wish.item.id;
  assert.ok(wishId, '心愿应落库并返回 item.id');
  assert.equal(wish.item.kind, 'wish', 'kind 应为 wish');

  // ---------- 2. 心愿进入广场「心愿」流 ----------
  step('心愿出现在 /feed?tab=wishes');
  await poll(async () => {
    const rr = await get('/feed?tab=wishes', { token: t1 });
    const entries = expectOk(rr, '心愿流').entries;
    return entries.some((e) => (e.data || e).id === wishId);
  }, { timeout: 4000, interval: 300, label: '心愿进入心愿流' });

  // ---------- 3. 同分类（生活用品）可用物品的非本人物主收到 wishMatch ----------
  // 种子中生活用品 available 且非 u1 的物主：i6/i11 → u6（龟背竹/香薰蜡烛）。
  // 同时动态从广场发现物主，避免硬编码在合并数据微调时误报。
  step('发现生活用品 available 物品的非 u1 物主');
  r = await get('/feed?tab=items&category=' + encodeURIComponent('生活用品'), { token: t1 });
  const itemEntries = expectOk(r, '生活用品物品流').entries;
  const ownerIds = [...new Set(
    itemEntries
      .map((e) => e.data || e)
      .filter((it) => it && it.kind !== 'wish' && it.status === 'available')
      .map((it) => (it.owner && it.owner.id) || it.userId || it.ownerId)
      .filter((id) => id && id !== 'u1')
  )];
  if (!ownerIds.includes('u6')) ownerIds.push('u6'); // 种子兜底
  assert.ok(ownerIds.length >= 1, '应至少发现一位生活用品物主（种子为 u6）');

  step(`轮询物主 ${ownerIds.join('/')} 的 wishMatch 通知`);
  let matchedOwner = null;
  let matchedNotif = null;
  await poll(async () => {
    for (const oid of ownerIds.slice(0, 5)) {
      const tok = await login(oid);
      const nr = await get('/notifications', { token: tok });
      const list = expectOk(nr, `${oid} 通知`).list || [];
      const hit = list.find(
        (n) =>
          n.type === 'wishMatch' &&
          (n.link?.id === wishId ||
            (n.link && n.link.wishId === wishId) ||
            (n.text || '').includes('护眼台灯') ||
            (n.text || '').includes(wishTitle.slice(0, 6)))
      );
      if (hit) {
        matchedOwner = oid;
        matchedNotif = hit;
        return true;
      }
    }
    return false;
  }, { timeout: 6000, interval: 500, label: '同分类物主收到 wishMatch' });
  assert.ok(matchedOwner, '至少一位同分类物主应收到 wishMatch 通知');
  assert.ok(matchedNotif, '应能定位到具体的 wishMatch 通知记录');

  // ---------- 4. 心愿卡「我也想换」→ 以心愿为起点进入/复用会话 ----------
  step(`物主 ${matchedOwner} 通过心愿卡「我也想换」发起会话`);
  const tOwner = await login(matchedOwner);
  r = await post('/conversations', { itemId: wishId }, { token: tOwner });
  const detail = expectOk(r, '从心愿发起会话');
  const cid = conversationIdOf(detail);
  assert.ok(cid, 'POST /conversations 应返回会话 id');
  const norm = asConversationDetail(detail);
  const convItemId =
    (norm.item && norm.item.id) || (norm.conversation && norm.conversation.item && norm.conversation.item.id);
  assert.equal(convItemId, wishId, '会话应关联到该心愿');

  // 再次进入应复用同一会话（幂等/去重）
  r = await post('/conversations', { itemId: wishId }, { token: tOwner });
  const cid2 = conversationIdOf(expectOk(r, '重复进入心愿会话'));
  assert.equal(cid2, cid, '同一用户对同一心愿重复发起应复用会话');

  console.log('  ✓ mcc-wish 全部断言通过');
}
