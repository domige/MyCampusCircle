// E2E-2 · 广场四 Tab、分类/校区/搜索、发布可见、敏感词审核、点赞评论通知
// 对应 docs/04 E2E-2 与 docs/03 §3.3（物品/广场/互动）。

import {
  assert,
  get,
  post,
  login,
  adminLogin,
  expectOk,
  assertStatus,
  poll,
  step,
  unique,
} from './helpers.mjs';

export const suite = 'E2E-2 广场 / 搜索 / 发布 / 审核 / 互动';

function entriesOf(data) {
  assert.ok(data && Array.isArray(data.entries), 'feed 响应必须包含 entries 数组');
  return data.entries;
}
function entryData(e) {
  return e && e.data ? e.data : e;
}

export default async function run() {
  const t1 = await login('u1');
  const t3 = await login('u3');
  const at = await adminLogin();
  const suffix = unique('plaza');

  // ---------- 1. 广场四个 Tab 均可返回 ----------
  for (const tab of ['recommend', 'items', 'wishes', 'stories']) {
    step(`GET /feed?tab=${tab} 返回 entries`);
    const r = await get(`/feed?tab=${tab}`, { token: t1 });
    const data = expectOk(r, `feed ${tab}`);
    const entries = entriesOf(data);
    assert.ok(entries.length >= 1, `${tab} 流在种子数据下至少应有 1 条内容，实际 ${entries.length}`);
    const expectedType = { items: 'item', wishes: 'wish', stories: 'story' }[tab];
    if (expectedType) {
      for (const e of entries) {
        if (e.type) assert.equal(e.type, expectedType, `${tab} 流中的 entry.type 应为 ${expectedType}`);
      }
    }
    if (tab === 'recommend' && data.stats) {
      assert.ok(typeof data.stats.totalItems === 'number', 'feed.stats.totalItems 应为数字');
    }
  }

  // ---------- 2. 分类聚合 ----------
  step('GET /categories 返回分类及计数');
  let r = await get('/categories', { token: t1 });
  const cats = expectOk(r, '分类列表').categories;
  assert.ok(Array.isArray(cats) && cats.length >= 5, '种子应有 5 个物品分类');
  for (const c of cats) {
    assert.ok(c.name && c.color, '分类应包含 name/color');
    assert.ok(typeof c.count === 'number', '分类应包含 count');
  }

  // ---------- 3. 分类过滤 ----------
  step('按分类过滤：category=书籍教材 全部命中该分类');
  r = await get('/feed?tab=items&category=' + encodeURIComponent('书籍教材'), { token: t1 });
  let entries = entriesOf(expectOk(r, '分类过滤'));
  assert.ok(entries.length >= 1, '书籍教材分类下应有物品（如 i1/i9/i22）');
  for (const e of entries) {
    const d = entryData(e);
    assert.equal(d.category, '书籍教材', '分类过滤结果不得混入其他分类');
  }

  step('按校区过滤：campus=东校区（物品流）全部为东校区');
  r = await get('/feed?tab=items&campus=' + encodeURIComponent('东校区'), { token: t1 });
  entries = entriesOf(expectOk(r, '校区过滤'));
  assert.ok(entries.length >= 1, '东校区应有物品');
  for (const e of entries) {
    const d = entryData(e);
    if (d.campus) assert.equal(d.campus, '东校区', '校区过滤结果不得混入其他校区');
  }

  // ---------- 4. 搜索 i1 / 无结果 ----------
  step('搜索「小王子」命中种子物品 i1');
  r = await get('/feed?tab=items&q=' + encodeURIComponent('小王子'), { token: t1 });
  entries = entriesOf(expectOk(r, '搜索 小王子'));
  assert.ok(entries.length >= 1, '搜索「小王子」应至少命中 i1');
  assert.ok(
    entries.some((e) => entryData(e).id === 'i1' || (entryData(e).title || '').includes('小王子')),
    '搜索结果应包含 i1《小王子》'
  );

  step('搜索不存在的关键词返回空');
  r = await get('/feed?tab=items&q=' + encodeURIComponent('zzz不存在的词qwx998'), { token: t1 });
  entries = entriesOf(expectOk(r, '空搜索'));
  assert.equal(entries.length, 0, '不存在的关键词应返回空 entries');

  // ---------- 5. 发布普通物品 → 广场可见 ----------
  const title = `E2E广场测试相机${suffix}`;
  step(`u1 发布普通物品「${title}」→ approved/available`);
  r = await post(
    '/items',
    {
      kind: 'item',
      title,
      category: '电子产品',
      condition: '9成新',
      flaws: '边角有轻微使用痕迹',
      story: 'E2E 发布流程：陪我记录了整个大学的黄昏。',
      want: '想换一台便携打印机或手账本',
      openToOther: true,
      timeSlot: '工作日晚 7 点后',
      campus: '东校区',
      surprise: false,
      art: { emoji: '📷', from: '#E9D9C6', to: '#C9A487' },
    },
    { token: t1 }
  );
  const created = expectOk(r, '发布普通物品');
  const itemId = created.item && created.item.id;
  assert.ok(itemId, '发布响应缺少 item.id');
  assert.equal(created.item.status, 'available');
  assert.equal(created.item.review || created.review, 'approved');

  step('新物品详情可访问，且出现在搜索结果');
  r = await get(`/items/${itemId}`, { token: t1 });
  assert.equal(expectOk(r, '新物品详情').item.id, itemId);
  await poll(async () => {
    const rr = await get('/feed?tab=items&q=' + encodeURIComponent(title), { token: t1 });
    const list = expectOk(rr, '轮询新物品可见').entries;
    return list.some((e) => entryData(e).id === itemId);
  }, { timeout: 4000, interval: 300, label: '新发布物品进入广场' });

  // ---------- 6. 点赞 / 收藏 / 评论 → 物主通知 ----------
  step('u3 点赞、收藏、评论 u1 的新物品');
  r = await post(`/items/${itemId}/like`, {}, { token: t3 });
  const like = expectOk(r, '点赞');
  assert.equal(like.liked, true, '首次点赞 liked 应为 true');
  assert.ok(typeof like.likes === 'number' && like.likes >= 1, 'likes 计数应 >=1');

  r = await post(`/items/${itemId}/favorite`, {}, { token: t3 });
  const fav = expectOk(r, '收藏');
  assert.equal(fav.favorited, true, '收藏后 favorited 应为 true');

  r = await post(`/items/${itemId}/comments`, { text: 'E2E：你好，这台相机还在吗？想约个时间看看。' }, { token: t3 });
  const comment = expectOk(r, '评论').comment;
  assert.ok(comment && comment.id, '评论应返回 comment.id');
  assert.equal((comment.user || {}).id, 'u3', '评论作者应为 u3');
  assert.ok(comment.createdAt, '评论应包含 createdAt');

  step('u1 收到 like/comment 通知');
  const notif = await poll(async () => {
    const rr = await get('/notifications', { token: t1 });
    const list = expectOk(rr, 'u1 通知').list;
    const hasLike = list.some((n) => n.type === 'like' && (n.link?.id === itemId || (n.text || '').includes(title.slice(0, 8))));
    const hasComment = list.some((n) => n.type === 'comment' && (n.link?.id === itemId || (n.text || '').includes(title.slice(0, 8))));
    return hasLike && hasComment ? list : null;
  }, { timeout: 4000, interval: 400, label: '点赞与评论通知' });
  assert.ok(notif.length >= 2, '通知列表应包含互动通知');

  // ---------- 7. 敏感词物品：进入 pending，广场不可见，审核后可见 ----------
  const sensitiveTitle = `E2E代购特价香水${suffix}`;
  step(`发布含敏感词物品「${sensitiveTitle}」→ review=pending 且广场不可见`);
  r = await post(
    '/items',
    {
      kind: 'item',
      title: sensitiveTitle,
      category: '生活用品',
      condition: '全新',
      flaws: '',
      story: 'E2E 测试：该描述包含代购等敏感词，应进入人工审核。',
      want: '',
      openToOther: true,
      timeSlot: '周末',
      campus: '东校区',
      surprise: false,
      art: { emoji: '🧴' },
    },
    { token: t1 }
  );
  const sensitive = expectOk(r, '发布敏感词物品');
  const sensitiveId = sensitive.item && sensitive.item.id;
  assert.ok(sensitiveId, '敏感词物品也应落库并返回 id');
  assert.equal(sensitive.item.review || sensitive.review, 'pending', '命中敏感词时 review 应为 pending');

  r = await get('/feed?tab=items&q=' + encodeURIComponent(sensitiveTitle), { token: t1 });
  entries = entriesOf(expectOk(r, '敏感物品广场搜索'));
  assert.ok(
    !entries.some((e) => entryData(e).id === sensitiveId),
    'pending 敏感物品不得出现在广场/搜索结果'
  );

  step('管理端审核队列包含该物品，通过后广场可见');
  r = await get('/admin/items?review=pending', { adminToken: at });
  const pendingItems = expectOk(r, '待审核物品队列').list || [];
  assert.ok(pendingItems.some((x) => x.id === sensitiveId), '管理端 pending 物品队列应包含新物品');

  r = await post(`/admin/items/${sensitiveId}/review`, { action: 'approve', reason: 'E2E 复核通过' }, { adminToken: at });
  const reviewResp = expectOk(r, '管理员通过物品');
  assert.ok(reviewResp.ok !== false, '物品审核应成功');

  await poll(async () => {
    const rr = await get('/feed?tab=items&q=' + encodeURIComponent(sensitiveTitle), { token: t1 });
    const list = expectOk(rr, '审核后搜索').entries;
    return list.some((e) => entryData(e).id === sensitiveId);
  }, { timeout: 4000, interval: 400, label: '审核通过后敏感物品可见' });

  console.log('  ✓ mcc-plaza 全部断言通过');
}
