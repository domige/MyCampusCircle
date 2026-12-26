'use strict';

/**
 * OWNER: A3 — 惰性定时：演示机器人回复与交换推进
 *
 * 任务写入 scheduled 集合（重启不丢），由 server/router.js 的 tick() 在每个 API 请求前
 * 调用 flushDue() 结算到期任务；无常驻定时器。dedupeKey 防止重复推进，
 * 机器人动作走 system 模式，不会再排新的机器人任务。
 *
 * 导出：flushDue, scheduleBotReply, scheduleExchangeAction, enabled
 */

const store = require('../lib/store');
const U = require('../lib/util');
const scheduler = require('../lib/scheduler');

const MAX_PER_FLUSH = 10;
const REPLY_DELAY = [2600, 4800];

const REPLIES = {
  offer: [
    '收到报价卡啦，我看看这件东西～',
    '这个我挺喜欢的，可以再聊聊细节吗？',
    '报价卡看到了，成色和描述一致的话我这边没问题。',
  ],
  meet: [
    '时间地点我记下了，到时候见～',
    '好呀，这个时间我可以，到时我把东西带上。',
    '约定卡收到，那天我提前十分钟到。',
  ],
  time: [
    '周三下午我有空，其他时间也能协调～',
    '时间没问题，你定地点吧，我都可以。',
    '那我们约在图书馆门口？人多好找。',
  ],
  greet: [
    '你好呀，我刚好看到你的消息～',
    '嗨，这件东西还在的，你想怎么换？',
    '在的，欢迎来聊～',
  ],
  trade: [
    '可以换的，你那边方便说一下成色和瑕疵吗？',
    '我挺想换这个的，要不你发一张报价卡？',
    '换的话没问题，我们先确认一下成色吧。',
  ],
  thanks: [
    '不客气，合作愉快～',
    '哈哈没事的，互相帮忙。',
    '也谢谢你，这次交换很顺利。',
  ],
  misc: [
    '嗯嗯，我明白你的意思。',
    '我再想想，稍后回复你～',
    '这个想法挺有意思的。',
    '可以的，你说个时间我们再对一下。',
  ],
};

function enabled() {
  return process.env.MCC_DEMO_BOT !== '0';
}

function pick(pool) {
  return pool[Math.floor(Math.random() * pool.length)];
}

/** 我方发出消息后，排一条 2.6–4.8s 的对端自动回复 */
function scheduleBotReply(conv, message, botId) {
  if (!enabled()) return null;
  const [min, max] = REPLY_DELAY;
  const dueAt = Date.now() + min + Math.floor(Math.random() * (max - min + 1));
  return scheduler.schedule(
    'botReply',
    dueAt,
    { conversationId: conv.id, userId: message.senderId, botId, messageId: message.id },
    `botReply:${conv.id}:${message.id}`
  );
}

/** 排一条对端的交换单动作（agree / confirm / complete） */
function scheduleExchangeAction(ex, action, actorId, delayMs) {
  if (!enabled()) return null;
  return scheduler.schedule(
    'exchangeAction',
    Date.now() + delayMs,
    { exchangeId: ex.id, action, actorId },
    `exchange:${ex.id}:${action}:${actorId}`
  );
}

/** 按最后一条用户消息选话术：报价卡 → 约定卡 → 时间 → 寒暄 → 换/报价 → 感谢 → 随机池 */
function replyFor(message) {
  if (message.type === 'offer') return pick(REPLIES.offer);
  if (message.type === 'meet') return pick(REPLIES.meet);
  const text = message.text || '';
  if (/时间|见面|约/.test(text)) return pick(REPLIES.time);
  if (/你好|嗨|在吗|在不在|同学|hello|hi/i.test(text)) return pick(REPLIES.greet);
  if (/换|报价/.test(text)) return pick(REPLIES.trade);
  if (/谢谢|感谢|辛苦|麻烦/.test(text)) return pick(REPLIES.thanks);
  return pick(REPLIES.misc);
}

function botReply(payload) {
  const chat = require('./chat');
  const conv = U.conversationById(payload.conversationId);
  if (!conv || !conv.users.includes(payload.userId) || !conv.users.includes(payload.botId)) return false;

  const last = conv.messages.slice().reverse().find((m) => m.type !== 'system');
  if (!last || last.senderId === payload.botId) return false;

  const bot = U.userById(payload.botId);
  if (!bot) return false;

  chat.sendMessage(bot, conv.id, { type: 'text', text: replyFor(last) }, { system: true });
  return true;
}

function exchangeAction(payload) {
  const exchange = require('./exchange');
  const actor = U.userById(payload.actorId);
  if (!actor) return false;
  exchange.act(actor, payload.exchangeId, { action: payload.action }, { system: true });
  return true;
}

function run(task) {
  if (task.kind === 'botReply') return botReply(task.payload || {});
  if (task.kind === 'exchangeAction') return exchangeAction(task.payload || {});
  return false;
}

/** 结算到期任务：每次最多 MAX_PER_FLUSH 条，逐条 remove */
function flushDue() {
  if (!enabled()) return 0;
  const due = scheduler.dueTasks();
  let ticked = 0;

  for (const task of due) {
    if (ticked >= MAX_PER_FLUSH) break;
    scheduler.remove(task.id);
    ticked += 1;
    try {
      run(task);
    } catch (err) {
      // 状态已变化（例如交换单已取消）时静默跳过；其余异常记录一行
      if (!(err instanceof U.ApiError)) {
        console.warn(`[mcc:bot] 任务执行失败 ${task.kind}：${err.message}`);
      }
    }
  }

  if (ticked) store.save();
  return ticked;
}

module.exports = { flushDue, scheduleBotReply, scheduleExchangeAction, enabled };
