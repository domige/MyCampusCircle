// E2E-6 · 感谢反馈：未完成不能感谢；完成后 thanksCount、感谢通知、纪念册、公开故事
// 对应 docs/04 E2E-6 与 docs/03 §3.6（feedback / memories）。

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
} from './helpers.mjs';

export const suite = 'E2E-6 感谢 / 纪念册 / 公开故事';

export default async function run(state) {
  const t1 = await login('u1');
  const t3 = await login('u3');
  const suffix = unique('thanks');

  // ---------- 1. 未完成的交换单(e2, agreed)不能提交感谢 ----------
  step('对未完成交换单 e2 提交 feedback → 409 CONFLICT_STATE');
  let r = await post(
    '/exchanges/e2/feedback',
    { moods: ['惊喜'], ratings: ['友好'], card: 'E2E 不应被接受的感谢', public: false },
    { token: t1 }
  );
  assertStatus(r, 409, '未完成交换提交感谢');
  assertCode(r, 'CONFLICT_STATE', '未完成交换提交感谢');

  // ---------- 2. 使用 exchange 套件产出的已完成交换单 ----------
  const eid = state && state.completedExchangeId;
  assert.ok(
    eid,
    '缺少 mcc-exchange 产出的已完成交换单（请确认 mcc-exchange 在本文件之前运行且通过）'
  );

  const fetchMe = async (tok) => (expectOk(await get('/me', { token: tok }), '/me').me);
  const thanksBefore = (await fetchMe(t3)).thanksCount || 0;

  // ---------- 3. u1 提交结构化感谢 + 公开故事 ----------
  const storyTitle = `E2E 一盏台灯换来的朋友 ${suffix}`;
  step(`u1 对 ${eid} 提交感谢（含公开故事）`);
  r = await post(
    `/exchanges/${eid}/feedback`,
    {
      moods: ['惊喜', '认识新朋友'],
      ratings: ['描述真实', '友好', '准时'],
      card: 'E2E：谢谢你认真包装，见面交换的下午非常愉快，期待下次校园市集再遇。',
      public: true,
      storyTitle,
    },
    { token: t1 }
  );
  const ex = asExchange(expectOk(r, '提交感谢'));
  const fb = ex.feedbacks || {};
  // 兼容三种返回形态：契约 ExchangeView 的 {mine,...}、数组、种子式 {u1:{...}} 映射
  const mine =
    fb.mine ||
    fb['u1'] ||
    (Array.isArray(fb.list) ? fb.list.find((f) => (f.from || f.userId || f.authorId) === 'u1') : null) ||
    (Array.isArray(fb) ? fb.find((f) => (f.from || f.userId) === 'u1') : null);
  assert.ok(mine, '反馈后应能在 exchange.feedbacks 中看到本人反馈');
  assert.equal(ex.canFeedback, false, '每人每单只能反馈一次，提交后 canFeedback 应为 false');

  // 重复反馈 → 409
  step('同一用户重复提交感谢 → 409 CONFLICT_STATE');
  r = await post(
    `/exchanges/${eid}/feedback`,
    { moods: ['开心'], ratings: ['友好'], card: '重复反馈', public: false },
    { token: t1 }
  );
  assertStatus(r, 409, '重复感谢');
  assertCode(r, 'CONFLICT_STATE', '重复感谢');

  // ---------- 4. 对方 thanksCount +1 且收到 thanks 通知 ----------
  step('u3 thanksCount +1，并收到 thanks 通知');
  await poll(async () => {
    const me3 = await fetchMe(t3);
    return (me3.thanksCount || 0) === thanksBefore + 1;
  }, { timeout: 4000, interval: 400, label: '对方 thanksCount 增加' });

  await poll(async () => {
    const nr = await get('/notifications', { token: t3 });
    const list = expectOk(nr, 'u3 通知').list || [];
    return list.some((n) => n.type === 'thanks' && (n.link?.id === eid || n.link?.exchangeId === eid));
  }, { timeout: 4000, interval: 400, label: '感谢通知' });

  // ---------- 5. 纪念册出现该交换 ----------
  step('GET /memories 包含该交换与反馈内容');
  r = await get('/memories', { token: t1 });
  const memories = expectOk(r, '纪念册').memories || [];
  const mem = memories.find((m) => m.exchangeId === eid || m.id === eid || (m.exchange && m.exchange.id === eid));
  assert.ok(mem, '纪念册应包含已完成且有反馈的交换');
  const memOther = mem.other || (mem.exchange && { id: (mem.exchange.responder || {}).id });
  assert.equal(memOther && memOther.id, 'u3', '纪念册卡片对方应为 u3');
  const memCard =
    (mem.myFeedback && (mem.myFeedback.card || mem.myFeedback.content)) ||
    (mem.feedback && mem.feedback.card);
  assert.ok(memCard && memCard.includes('E2E'), '纪念册应展示本人感谢卡内容');

  // ---------- 6. 公开故事进入广场故事流 ----------
  step('公开反馈生成故事并出现在 /feed?tab=stories');
  const publicStoryId = ex.publicStoryId || (r.data && r.data.story && r.data.story.id);
  const story = await poll(async () => {
    const sr = await get('/feed?tab=stories', { token: t1 });
    const entries = expectOk(sr, '故事流').entries || [];
    const hit = entries
      .map((e) => e.data || e)
      .find((s) => s.id === publicStoryId || s.exchangeId === eid || (s.title || '').includes(suffix));
    return hit || null;
  }, { timeout: 4000, interval: 400, label: '公开故事进入故事流' });
  assert.ok(story, 'public=true 的感谢应生成公开故事');
  assert.ok((story.title || '').length > 0, '故事应包含标题（缺省标题由契约模板生成）');

  console.log('  ✓ mcc-thanks 全部断言通过');
}
