'use strict';

/**
 * OWNER: A3 — 交换单状态机、双方快照、感谢卡、纪念册
 * 导出：createExchange, getExchange, act, submitFeedback, listExchanges, memories, exchangeView, actionsFor
 * 契约：docs/03-接口契约.md §2.5、§3.4、§4；状态机唯一实现
 */

const store = require('../lib/store');
const U = require('../lib/util');
const chat = require('./chat');
const automation = require('./automation');

const ACTIVE_STATUSES = ['requested', 'agreed', 'confirmed'];
const ACTIONS = ['agree', 'proposeMeet', 'confirm', 'complete', 'cancel', 'reportAbnormal'];
const MOODS = ['开心', '惊喜', '治愈', '认识新朋友', '物尽其用'];
const RATINGS = ['描述真实', '准时', '友好'];
const MAX_CARD = 140;

/** 演示机器人延迟（毫秒），见契约 §5 */
const BOT_DELAY = { agree: 3200, confirm: 3000, confirmOnOpen: 2600, complete: 2800 };

function str(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function textLen(v) {
  return Array.from(String(v || '')).length;
}

function roleOf(ex, userId) {
  if (ex.requesterId === userId) return 'requester';
  if (ex.responderId === userId) return 'responder';
  return null;
}

function requireParticipant(ex, me) {
  const role = roleOf(ex, me.id);
  if (!role) throw new U.ApiError('FORBIDDEN', '只有交换双方可以查看或操作', 403);
  return role;
}

function otherIdOf(ex, role) {
  return role === 'requester' ? ex.responderId : ex.requesterId;
}

function otherRoleOf(role) {
  return role === 'requester' ? 'responder' : 'requester';
}

function stateError(name, status) {
  return new U.ApiError('CONFLICT_STATE', `当前状态（${status}）不能执行「${name}」`, 409);
}

function snapshotOf(item) {
  return {
    title: item.title,
    art: item.art,
    condition: item.condition,
    flaws: item.flaws,
    ownerId: item.ownerId,
  };
}

function exchangeLabel(ex) {
  const snapshot = ex.snapshot || {};
  const mine = (snapshot.requester || {}).title || '物品';
  const theirs = (snapshot.responder || {}).title || '物品';
  return `${mine} ⇄ ${theirs}`;
}

/** 同一物品同时只能有一张进行中的交换单 */
function activeExchangeFor(itemId) {
  return U.db().exchanges.find(
    (e) => ACTIVE_STATUSES.includes(e.status) && (e.itemId === itemId || e.offerItemId === itemId)
  );
}

/**
 * 前端按钮直接由它驱动：按角色与状态计算可执行动作。
 * me 可以是用户对象或用户 ID。
 */
function actionsFor(me, ex) {
  const meId = typeof me === 'string' ? me : me && me.id;
  const role = roleOf(ex, meId);
  if (!role) return [];
  const done = (list) => (list || []).includes(meId);

  if (ex.status === 'requested') {
    return role === 'responder' ? ['agree', 'proposeMeet', 'cancel'] : ['proposeMeet', 'cancel'];
  }
  if (ex.status === 'agreed') {
    const list = [];
    if (!done(ex.confirmedBy)) list.push('confirm');
    list.push('proposeMeet', 'cancel', 'reportAbnormal');
    return list;
  }
  if (ex.status === 'confirmed') {
    const list = [];
    if (!done(ex.completedBy)) list.push('complete');
    list.push('cancel', 'reportAbnormal');
    return list;
  }
  if (ex.status === 'completed') {
    return (ex.feedbacks || {})[meId] ? [] : ['feedback'];
  }
  return [];
}

function exchangeView(ex, viewerId) {
  const role = roleOf(ex, viewerId) || 'requester';
  const otherRole = otherRoleOf(role);
  const requester = U.userById(ex.requesterId);
  const responder = U.userById(ex.responderId);
  const otherId = otherIdOf(ex, role);
  const mineItemId = role === 'requester' ? ex.offerItemId : ex.itemId;
  const theirsItemId = role === 'requester' ? ex.itemId : ex.offerItemId;
  const mineItem = U.itemById(mineItemId);
  const theirsItem = U.itemById(theirsItemId);
  const feedbacks = ex.feedbacks || {};
  const snapshot = ex.snapshot || {};

  return {
    id: ex.id,
    status: ex.status,
    meetTime: ex.meetTime,
    meetPlace: ex.meetPlace,
    conversationId: ex.conversationId || null,
    requester: U.publicUser(requester, viewerId),
    responder: U.publicUser(responder, viewerId),
    other: U.publicUser(role === 'requester' ? responder : requester, viewerId),
    myRole: role,
    mine: snapshot[role] || null,
    theirs: snapshot[otherRole] || null,
    mineItemId,
    theirsItemId,
    mineItemStatus: mineItem ? mineItem.status : null,
    theirsItemStatus: theirsItem ? theirsItem.status : null,
    timeline: ex.timeline || [],
    actions: actionsFor(viewerId, ex),
    agreedBy: ex.agreedBy || [],
    confirmedBy: ex.confirmedBy || [],
    completedBy: ex.completedBy || [],
    feedbacks: {
      mine: feedbacks[viewerId] || null,
      theirs: feedbacks[otherId] || null,
      count: Object.keys(feedbacks).length,
    },
    canFeedback: ex.status === 'completed' && !feedbacks[viewerId],
    publicStoryId: ex.publicStoryId || null,
    abnormalReason: ex.abnormalReason || null,
    createdAt: ex.createdAt,
    completedAt: ex.completedAt || null,
    serverTime: U.nowISO(),
  };
}

function resolveConversation(me, item, other, conversationId) {
  if (conversationId) {
    const conv = U.conversationById(conversationId);
    if (!conv) throw new U.ApiError('NOT_FOUND', '会话不存在', 404);
    if (!conv.users.includes(me.id) || !conv.users.includes(other.id)) {
      throw new U.ApiError('VALIDATION', '会话与这次交换的双方不匹配', 400);
    }
    return { conv, created: false };
  }
  return chat.ensureConversation(me, item, other);
}

/** POST /exchanges —— requester 是当前用户，responder 是物品物主 */
function createExchange(me, body) {
  U.requireVerified(me);

  const itemId = str(body.itemId);
  const offerItemId = str(body.offerItemId);
  if (!itemId || !offerItemId) throw new U.ApiError('VALIDATION', '需要选择对方的物品和自己的物品', 400);

  const item = U.itemById(itemId);
  if (!item || item.review === 'hidden') throw new U.ApiError('NOT_FOUND', '想换的物品不存在或已下架', 404);
  const offerItem = U.itemById(offerItemId);
  if (!offerItem) throw new U.ApiError('NOT_FOUND', '用来交换的物品不存在', 404);

  if (item.ownerId === me.id) throw new U.ApiError('VALIDATION', 'itemId 必须是对方的物品', 400);
  if (offerItem.ownerId !== me.id) throw new U.ApiError('FORBIDDEN', '只能用自己的物品发起交换', 403);

  const meetTime = str(body.meetTime);
  const meetPlace = str(body.meetPlace);
  if (!meetTime || !meetPlace) throw new U.ApiError('VALIDATION', '需要填写见面时间和地点', 400);

  for (const target of [item, offerItem]) {
    if (target.status === 'exchanged') {
      throw new U.ApiError('CONFLICT_STATE', `「${target.title}」已经交换完成`, 409);
    }
    if (activeExchangeFor(target.id)) {
      throw new U.ApiError('CONFLICT_STATE', `「${target.title}」已有进行中的交换单`, 409);
    }
  }

  const responder = U.userById(item.ownerId);
  chat.assertCanTalk(me, responder);

  const { conv } = resolveConversation(me, item, responder, str(body.conversationId));
  const now = U.nowISO();
  const exchange = {
    id: U.uid('e'),
    conversationId: conv.id,
    requesterId: me.id,
    responderId: responder.id,
    itemId: item.id,
    offerItemId: offerItem.id,
    snapshot: {
      requester: snapshotOf(offerItem),
      responder: snapshotOf(item),
    },
    meetTime,
    meetPlace,
    status: 'requested',
    agreedBy: [],
    confirmedBy: [],
    completedBy: [],
    timeline: [{ at: now, text: `${me.nickname} 发起交换`, actorId: me.id }],
    feedbacks: {},
    publicStoryId: null,
    abnormalReason: null,
    createdAt: now,
    completedAt: null,
    nextAuto: null,
  };

  U.db().exchanges.push(exchange);
  item.status = 'reserved';
  offerItem.status = 'reserved';
  conv.exchangeId = exchange.id;
  chat.appendSystemMessage(
    conv,
    `${me.nickname} 发起交换：用「${offerItem.title}」换「${item.title}」，约定 ${meetTime} · ${meetPlace}`
  );
  conv.readBy = conv.readBy || {};
  conv.readBy[me.id] = now;
  store.save();

  U.notify(
    responder.id,
    'exchange',
    `${me.nickname} 想用「${offerItem.title}」换你的「${item.title}」`,
    { page: 'exchange', id: exchange.id }
  );

  automation.scheduleExchangeAction(exchange, 'agree', responder.id, BOT_DELAY.agree);

  return { exchange: exchangeView(exchange, me.id) };
}

/** 打开「agreed 且我已确认、对方未确认」的交换单时，让机器人推进对方确认 */
function maybeScheduleConfirm(ex, me, role) {
  const otherId = otherIdOf(ex, role);
  const confirmedBy = ex.confirmedBy || [];
  if (ex.status === 'agreed' && confirmedBy.includes(me.id) && !confirmedBy.includes(otherId)) {
    automation.scheduleExchangeAction(ex, 'confirm', otherId, BOT_DELAY.confirmOnOpen);
  }
}

/** GET /exchanges/:id */
function getExchange(me, exchangeId) {
  const ex = U.exchangeById(exchangeId);
  if (!ex) throw new U.ApiError('NOT_FOUND', '交换单不存在', 404);
  const role = requireParticipant(ex, me);
  maybeScheduleConfirm(ex, me, role);
  return { exchange: exchangeView(ex, me.id) };
}

/**
 * POST /exchanges/:id/actions
 * opts.system：演示机器人代对端执行（跳过认证，且不再排机器人任务）
 * 校验顺序：参与方 → 角色（403）→ 幂等（重复动作不重复记录）→ 状态（409）
 */
function act(me, exchangeId, body, opts) {
  const system = !!(opts && opts.system);
  if (!system) U.requireVerified(me);

  const ex = U.exchangeById(exchangeId);
  if (!ex) throw new U.ApiError('NOT_FOUND', '交换单不存在', 404);
  const role = requireParticipant(ex, me);

  const action = str(body.action);
  if (!ACTIONS.includes(action)) throw new U.ApiError('VALIDATION', '不支持的动作', 400);

  const otherId = otherIdOf(ex, role);
  const other = U.userById(otherId);
  const conv = ex.conversationId ? U.conversationById(ex.conversationId) : null;
  const now = U.nowISO();

  const performed = { agree: ex.agreedBy, confirm: ex.confirmedBy, complete: ex.completedBy }[action];
  if (performed && performed.includes(me.id)) {
    // 终态交换单上的重复 complete 视为状态冲突，而不是成功幂等重放
    if (action === 'complete' && ex.status === 'completed') throw stateError('完成', ex.status);
    return { exchange: exchangeView(ex, me.id) };
  }

  let timelineText = '';
  let notifyText = '';
  let notifyLink = { page: 'exchange', id: ex.id };

  if (action === 'agree') {
    if (role !== 'responder') throw new U.ApiError('FORBIDDEN', '只有对方可以同意这次交换', 403);
    if (ex.status !== 'requested') throw stateError('同意', ex.status);
    ex.agreedBy.push(me.id);
    ex.status = 'agreed';
    timelineText = `${me.nickname} 同意了这次交换`;
    notifyText = `${me.nickname} 已同意交换，去确认时间地点吧`;
  } else if (action === 'proposeMeet') {
    if (ex.status !== 'requested' && ex.status !== 'agreed') throw stateError('改约', ex.status);
    const meetTime = str(body.meetTime) || ex.meetTime;
    const meetPlace = str(body.meetPlace) || ex.meetPlace;
    if (!meetTime || !meetPlace) throw new U.ApiError('VALIDATION', '需要填写见面时间和地点', 400);
    ex.meetTime = meetTime;
    ex.meetPlace = meetPlace;
    ex.confirmedBy = [];
    timelineText = `${me.nickname} 提议：${meetTime} · ${meetPlace}`;
    notifyText = `${me.nickname} 提议 ${meetTime} 在 ${meetPlace} 见面，去确认吧`;
  } else if (action === 'confirm') {
    if (ex.status !== 'agreed') throw stateError('确认', ex.status);
    ex.confirmedBy.push(me.id);
    if (ex.confirmedBy.length >= 2) {
      ex.status = 'confirmed';
      timelineText = `双方确认时间与地点：${ex.meetPlace}`;
      notifyText = `双方都已确认，${ex.meetTime} 在 ${ex.meetPlace} 见面`;
    } else {
      timelineText = `${me.nickname} 已确认时间地点，等待对方确认`;
      notifyText = `${me.nickname} 已确认时间地点，等你确认`;
    }
  } else if (action === 'complete') {
    if (ex.status !== 'confirmed') throw stateError('完成', ex.status);
    ex.completedBy.push(me.id);
    if (ex.completedBy.length >= 2) {
      ex.status = 'completed';
      ex.completedAt = now;
      for (const id of [ex.itemId, ex.offerItemId]) {
        const item = U.itemById(id);
        if (item) item.status = 'exchanged';
      }
      for (const id of [ex.requesterId, ex.responderId]) {
        const user = U.userById(id);
        if (user) user.exchangeCount = (user.exchangeCount || 0) + 1;
      }
      timelineText = '交换完成，物品已交接';
      notifyText = `交换完成，去给${other ? other.nickname : '对方'}留一张感谢卡吧`;
      notifyLink = { page: 'thanks', id: ex.id };
    } else {
      timelineText = `${me.nickname} 已确认完成，等待对方确认`;
      notifyText = `${me.nickname} 已确认交换完成，等你确认`;
    }
  } else if (action === 'cancel') {
    if (!ACTIVE_STATUSES.includes(ex.status)) throw stateError('取消', ex.status);
    const reason = str(body.reason);
    ex.status = 'cancelled';
    for (const id of [ex.itemId, ex.offerItemId]) {
      const item = U.itemById(id);
      if (item && item.status === 'reserved') item.status = 'available';
    }
    timelineText = `${me.nickname} 取消了交换${reason ? `：${reason}` : ''}`;
    notifyText = `${me.nickname} 取消了这次交换${reason ? `：${reason}` : ''}`;
  } else {
    if (ex.status !== 'agreed' && ex.status !== 'confirmed') throw stateError('反馈异常', ex.status);
    const reason = str(body.reason) || '交换过程中出现异常';
    const detail = str(body.detail) || reason;
    ex.status = 'abnormal';
    ex.abnormalReason = reason;
    U.db().reports.unshift({
      id: U.uid('r'),
      reporterId: me.id,
      targetType: 'exchange',
      targetId: ex.id,
      targetLabel: exchangeLabel(ex),
      reason,
      detail,
      status: 'open',
      resolution: null,
      exchangeId: ex.id,
      createdAt: now,
      resolvedAt: null,
    });
    timelineText = `${me.nickname} 反馈异常：${reason}`;
    notifyText = `${me.nickname} 反馈了交换异常，平台会介入处理`;
  }

  ex.timeline.push({ at: now, text: timelineText, actorId: me.id });
  if (conv) chat.appendSystemMessage(conv, timelineText);
  store.save();

  if (other) U.notify(other.id, 'exchange', notifyText, notifyLink);

  if (!system) {
    if (action === 'confirm' && ex.status === 'agreed') {
      automation.scheduleExchangeAction(ex, 'confirm', otherId, BOT_DELAY.confirm);
    }
    if (action === 'complete' && ex.status === 'confirmed') {
      automation.scheduleExchangeAction(ex, 'complete', otherId, BOT_DELAY.complete);
    }
  }

  return { exchange: exchangeView(ex, me.id) };
}

function pickEnum(value, allowed, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new U.ApiError('VALIDATION', `${label}需要是数组`, 400);
  const out = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !allowed.includes(entry)) {
      throw new U.ApiError('VALIDATION', `${label}不合法`, 400);
    }
    if (!out.includes(entry)) out.push(entry);
  }
  return out;
}

/** POST /exchanges/:id/feedback —— completed 后每人一次 */
function submitFeedback(me, exchangeId, body) {
  U.requireVerified(me);

  const ex = U.exchangeById(exchangeId);
  if (!ex) throw new U.ApiError('NOT_FOUND', '交换单不存在', 404);
  const role = requireParticipant(ex, me);

  if (ex.status !== 'completed') throw new U.ApiError('CONFLICT_STATE', '交换完成后才可以留下感谢', 409);
  ex.feedbacks = ex.feedbacks || {};
  if (ex.feedbacks[me.id]) throw new U.ApiError('CONFLICT_STATE', '你已经留下过感谢卡了', 409);

  const moods = pickEnum(body.moods, MOODS, '心情');
  const ratings = pickEnum(body.ratings, RATINGS, '评价');
  const card = str(body.card);
  if (textLen(card) > MAX_CARD) throw new U.ApiError('VALIDATION', `留言不能超过 ${MAX_CARD} 字`, 400);
  if (!moods.length && !card) throw new U.ApiError('VALIDATION', '至少选择一个心情或写一句留言', 400);

  const isPublic = body.public === true;
  const now = U.nowISO();
  const otherId = otherIdOf(ex, role);
  const other = U.userById(otherId);

  ex.feedbacks[me.id] = { moods, ratings, card, public: isPublic, at: now };
  if (other) other.thanksCount = (other.thanksCount || 0) + 1;
  ex.timeline.push({ at: now, text: `${me.nickname} 留下了感谢卡`, actorId: me.id });

  if (isPublic && !ex.publicStoryId) {
    const snapshot = ex.snapshot || {};
    const mine = snapshot[role] || {};
    const theirs = snapshot[otherRoleOf(role)] || {};
    const story = {
      id: U.uid('s'),
      userId: me.id,
      exchangeId: ex.id,
      mood: moods[0] || '开心',
      title: str(body.storyTitle) || `我用「${mine.title}」，换到了「${theirs.title}」`,
      content: card || `用「${mine.title}」换到了「${theirs.title}」，心情是${moods.join('、') || '开心'}。`,
      art: mine.art || null,
      likes: [],
      comments: [],
      review: 'approved',
      createdAt: now,
    };
    U.db().stories.unshift(story);
    ex.publicStoryId = story.id;
  }

  store.save();
  if (other) {
    U.notify(other.id, 'thanks', `${me.nickname} 给你留下了一张感谢卡`, { page: 'thanks', id: ex.id });
  }

  return { exchange: exchangeView(ex, me.id) };
}

/** GET /exchanges?status=&role= */
function listExchanges(me, query) {
  const q = query || {};
  const status = str(q.status);
  const role = str(q.role);

  let list = U.db().exchanges.filter((e) => roleOf(e, me.id));
  if (status) list = list.filter((e) => e.status === status);
  if (role) list = list.filter((e) => roleOf(e, me.id) === role);
  list = list.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

  return { exchanges: list.map((e) => exchangeView(e, me.id)) };
}

/** GET /memories —— 我参与的 completed 交换，按 completedAt 倒序 */
function memories(me) {
  const db = U.db();
  const list = db.exchanges
    .filter((e) => e.status === 'completed' && roleOf(e, me.id))
    .sort((a, b) => ((a.completedAt || '') < (b.completedAt || '') ? 1 : -1))
    .map((ex) => {
      const role = roleOf(ex, me.id);
      const otherId = otherIdOf(ex, role);
      const snapshot = ex.snapshot || {};
      const feedbacks = ex.feedbacks || {};
      const myFeedback = feedbacks[me.id] || null;
      const theirFeedback = feedbacks[otherId] || null;
      const story = ex.publicStoryId ? db.stories.find((s) => s.id === ex.publicStoryId) : null;
      return {
        exchangeId: ex.id,
        completedAt: ex.completedAt || null,
        mine: snapshot[role] || null,
        theirs: snapshot[otherRoleOf(role)] || null,
        other: U.publicUser(U.userById(otherId), me.id),
        myFeedback,
        theirFeedback,
        mood: (myFeedback && myFeedback.moods[0]) || (theirFeedback && theirFeedback.moods[0]) || null,
        storyId: ex.publicStoryId || null,
        storyTitle: story ? story.title : null,
      };
    });

  return { memories: list };
}

module.exports = {
  createExchange,
  getExchange,
  act,
  submitFeedback,
  listExchanges,
  memories,
  exchangeView,
  actionsFor,
};
