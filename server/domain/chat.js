'use strict';

/**
 * OWNER: A3 — 会话、消息、报价卡、约定卡、已读、免打扰
 * 导出：listConversations, openConversation, getConversation, sendMessage, markRead, mute,
 *       ensureConversation, appendSystemMessage, assertCanTalk
 * 契约：docs/03-接口契约.md §2.4、§3.4、§6
 */

const store = require('../lib/store');
const U = require('../lib/util');
const automation = require('./automation');

const MAX_TEXT = 300;
const MESSAGE_TYPES = ['text', 'offer', 'meet'];

function str(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function textLen(v) {
  return Array.from(String(v || '')).length;
}

function otherIdOf(conv, meId) {
  return conv.users.find((u) => u !== meId) || null;
}

function requireConversation(convId) {
  const conv = U.conversationById(convId);
  if (!conv) throw new U.ApiError('NOT_FOUND', '会话不存在', 404);
  return conv;
}

function requireParticipant(conv, me) {
  if (!conv.users.includes(me.id)) {
    throw new U.ApiError('FORBIDDEN', '只有会话双方可以查看', 403);
  }
}

/** 拉黑与消息权限（all / friends / none），openConversation 与 sendMessage 都要校验 */
function assertCanTalk(me, other) {
  if (!other) throw new U.ApiError('NOT_FOUND', '对方账号不存在', 404);
  if ((me.blocked || []).includes(other.id) || (other.blocked || []).includes(me.id)) {
    throw new U.ApiError('BLOCKED', '你们之间已无法发消息', 403);
  }
  const policy = other.messagePolicy || 'all';
  if (policy === 'none') {
    throw new U.ApiError('BLOCKED', `${other.nickname} 已关闭消息`, 403);
  }
  if (policy === 'friends') {
    const isFriend = (other.friends || []).includes(me.id) || (me.friends || []).includes(other.id);
    if (!isFriend) throw new U.ApiError('BLOCKED', `${other.nickname} 只接受好友的消息`, 403);
  }
}

function systemMessage(text, at) {
  return {
    id: U.uid('m'),
    senderId: 'system',
    type: 'system',
    text,
    payload: null,
    createdAt: at || U.nowISO(),
  };
}

/** 往会话里追加一条系统消息（交换单动作也复用它，保证聊天页能看到进展） */
function appendSystemMessage(conv, text) {
  const at = U.nowISO();
  const message = systemMessage(text, at);
  conv.messages.push(message);
  conv.updatedAt = at;
  return message;
}

/** 同 item + 用户对复用会话；没有则新建并插入开场系统消息 */
function ensureConversation(me, item, other) {
  const db = U.db();
  const existing = db.conversations.find(
    (c) => c.itemId === item.id && c.users.includes(me.id) && c.users.includes(other.id)
  );
  if (existing) return { conv: existing, created: false };

  const now = U.nowISO();
  const conv = {
    id: U.uid('c'),
    users: [me.id, other.id],
    itemId: item.id,
    exchangeId: null,
    messages: [systemMessage(`你们因为「${item.title}」开始聊天，想换什么可以直接发报价卡`, now)],
    readBy: { [me.id]: now },
    mutedBy: [],
    createdAt: now,
    updatedAt: now,
  };
  db.conversations.push(conv);
  store.save();
  return { conv, created: true };
}

function offerView(payload) {
  const item = U.itemById(payload.itemId);
  return {
    itemId: payload.itemId,
    title: payload.title || (item ? item.title : '已下架的物品'),
    art: payload.art || (item ? item.art : null),
    condition: payload.condition || (item ? item.condition : null),
    note: payload.note || '',
    status: item ? item.status : payload.status || null,
  };
}

function messageView(message, meId) {
  const view = {
    id: message.id,
    senderId: message.senderId,
    type: message.type,
    text: message.text,
    payload: message.payload || null,
    createdAt: message.createdAt,
    mine: message.senderId === meId,
  };
  if (message.type === 'offer' && message.payload && message.payload.itemId) {
    view.offer = offerView(message.payload);
  }
  return view;
}

function detail(conv, me) {
  const otherId = otherIdOf(conv, me.id);
  const item = U.itemById(conv.itemId);
  const exchange = conv.exchangeId ? U.exchangeById(conv.exchangeId) : null;
  return {
    conversation: U.conversationView(conv, me.id),
    other: U.publicUser(U.userById(otherId), me.id),
    item: item ? U.itemView(item, me.id) : null,
    exchange: exchange
      ? { id: exchange.id, status: exchange.status, meetTime: exchange.meetTime, meetPlace: exchange.meetPlace }
      : null,
    messages: conv.messages.map((m) => messageView(m, me.id)),
  };
}

function previewOf(message) {
  if (message.type === 'offer') return '[报价卡]';
  if (message.type === 'meet') return '[约定卡]';
  return message.text;
}

/** GET /conversations */
function listConversations(me) {
  const list = U.db()
    .conversations.filter((c) => c.users.includes(me.id))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
    .map((c) => U.conversationView(c, me.id));
  return { conversations: list };
}

/** POST /conversations —— 以物品为起点进入聊天 */
function openConversation(me, itemId) {
  U.requireVerified(me);
  const id = str(itemId);
  if (!id) throw new U.ApiError('VALIDATION', '缺少 itemId', 400);

  const item = U.itemById(id);
  if (!item || item.review === 'hidden') throw new U.ApiError('NOT_FOUND', '物品不存在或已下架', 404);
  if (item.ownerId === me.id) throw new U.ApiError('VALIDATION', '不能和自己发布的物品聊天', 400);

  const other = U.userById(item.ownerId);
  assertCanTalk(me, other);

  const { conv, created } = ensureConversation(me, item, other);
  conv.readBy = conv.readBy || {};
  conv.readBy[me.id] = U.nowISO();
  store.save();

  if (created) {
    U.notify(other.id, 'message', `${me.nickname} 想和你聊聊「${item.title}」`, { page: 'chat', id: conv.id });
  }
  return detail(conv, me);
}

/** GET /conversations/:id —— 详情并标记已读 */
function getConversation(me, convId) {
  const conv = requireConversation(convId);
  requireParticipant(conv, me);
  conv.readBy = conv.readBy || {};
  conv.readBy[me.id] = U.nowISO();
  store.save();
  return detail(conv, me);
}

/**
 * POST /conversations/:id/messages
 * opts.system：演示机器人以对端身份回复（跳过认证与拉黑校验，且不再排机器人任务）
 */
function sendMessage(me, convId, body, opts) {
  const system = !!(opts && opts.system);
  if (!system) U.requireVerified(me);

  const conv = requireConversation(convId);
  requireParticipant(conv, me);

  const otherId = otherIdOf(conv, me.id);
  const other = U.userById(otherId);
  if (!system) assertCanTalk(me, other);

  const type = str(body.type) || 'text';
  if (!MESSAGE_TYPES.includes(type)) throw new U.ApiError('VALIDATION', '不支持的消息类型', 400);

  let text = str(body.text);
  let payload = null;

  if (type === 'text') {
    if (!text) throw new U.ApiError('VALIDATION', '消息不能为空', 400);
  } else if (type === 'offer') {
    const item = U.itemById(str(body.itemId));
    if (!item) throw new U.ApiError('NOT_FOUND', '要报价的物品不存在', 404);
    if (item.ownerId !== me.id) throw new U.ApiError('FORBIDDEN', '只能用自己的物品发报价卡', 403);
    const note = str(body.note);
    if (textLen(note) > MAX_TEXT) throw new U.ApiError('VALIDATION', `备注不能超过 ${MAX_TEXT} 字`, 400);
    payload = {
      itemId: item.id,
      title: item.title,
      art: item.art,
      condition: item.condition,
      note,
    };
    if (!text) text = '发来一张报价卡';
  } else {
    const time = str(body.time);
    const place = str(body.place);
    if (!time || !place) throw new U.ApiError('VALIDATION', '约定卡需要填写时间和地点', 400);
    payload = { time, place };
    if (!text) text = `约定${time} · ${place}`;
  }

  if (textLen(text) > MAX_TEXT) throw new U.ApiError('VALIDATION', `消息不能超过 ${MAX_TEXT} 字`, 400);

  const now = U.nowISO();
  const message = { id: U.uid('m'), senderId: me.id, type, text, payload, createdAt: now };
  conv.messages.push(message);
  conv.updatedAt = now;
  conv.readBy = conv.readBy || {};
  conv.readBy[me.id] = now;
  store.save();

  if (other && !(conv.mutedBy || []).includes(other.id)) {
    const preview = previewOf(message);
    const short = textLen(preview) > 40 ? `${Array.from(preview).slice(0, 40).join('')}…` : preview;
    U.notify(other.id, 'message', `${me.nickname}：${short}`, { page: 'chat', id: conv.id });
  }

  if (!system) automation.scheduleBotReply(conv, message, otherId);

  return { message: messageView(message, me.id), conversation: U.conversationView(conv, me.id) };
}

/** POST /conversations/:id/read */
function markRead(me, convId) {
  const conv = requireConversation(convId);
  requireParticipant(conv, me);
  conv.readBy = conv.readBy || {};
  conv.readBy[me.id] = U.nowISO();
  store.save();
  return { ok: true };
}

/** POST /conversations/:id/mute —— 不传 muted 则切换 */
function mute(me, convId, muted) {
  const conv = requireConversation(convId);
  requireParticipant(conv, me);
  const list = conv.mutedBy || [];
  const want = typeof muted === 'boolean' ? muted : !list.includes(me.id);
  conv.mutedBy = want ? Array.from(new Set([...list, me.id])) : list.filter((u) => u !== me.id);
  store.save();
  return { muted: want };
}

module.exports = {
  listConversations,
  openConversation,
  getConversation,
  sendMessage,
  markRead,
  mute,
  ensureConversation,
  appendSystemMessage,
  assertCanTalk,
};
