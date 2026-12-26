'use strict';

/**
 * OWNER: A4 — 好友、关注、通知列表与已读
 * 契约：docs/03-接口契约.md §2.6 / §3.5
 * 导出：addFriend, toggleFollow, friends, notifications, readNotifications
 *
 * 只写 users[].friends、follows、notifications.read 三个位置；
 * 通知的产生仍由各域调用 util.notify 完成，本域只负责聚合与已读。
 */

const store = require('../lib/store');
const U = require('../lib/util');

function db() {
  return store.get();
}

function requireMe(me) {
  if (!me) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  return me;
}

function targetUser(id) {
  if (!id) throw new U.ApiError('VALIDATION', '缺少用户 ID');
  const user = U.userById(id);
  if (!user) throw new U.ApiError('NOT_FOUND', '用户不存在', 404);
  return user;
}

function friendIds(user) {
  if (!Array.isArray(user.friends)) user.friends = [];
  return user.friends;
}

/** 最近一条「我 ↔ 对方」的会话（按 updatedAt 取最新，不是第一条） */
function latestConversation(meId, otherId) {
  let latest = null;
  db().conversations.forEach((conv) => {
    if (!Array.isArray(conv.users) || !conv.users.includes(otherId)) return;
    if (!conv.users.includes(meId)) return;
    if (!latest || String(conv.updatedAt) > String(latest.updatedAt)) latest = conv;
  });
  return latest;
}

/** 双向加好友（幂等）。已存在时 already=true 且不重复写。 */
function addFriend(me, targetId) {
  requireMe(me);
  if (targetId === me.id) throw new U.ApiError('VALIDATION', '不能加自己为好友');
  const target = targetUser(targetId);

  const mine = friendIds(me);
  const theirs = friendIds(target);
  const already = mine.includes(target.id) || theirs.includes(me.id);

  let changed = false;
  if (!mine.includes(target.id)) {
    mine.push(target.id);
    changed = true;
  }
  if (!theirs.includes(me.id)) {
    theirs.push(me.id);
    changed = true;
  }
  if (changed) store.save();

  if (!already) {
    U.notify(target.id, 'friend', `${me.nickname} 通过一次交换和你成为了好友，去打个招呼吧`, {
      page: 'profile',
      id: me.id,
    });
  }

  return { friend: true, already, user: U.publicUser(target, me.id) };
}

/** 关注 / 取关切换（follows 以 followerId+followeeId 唯一） */
function toggleFollow(me, targetId) {
  requireMe(me);
  if (targetId === me.id) throw new U.ApiError('VALIDATION', '不能关注自己');
  const target = targetUser(targetId);

  const follows = db().follows;
  const index = follows.findIndex((f) => f.followerId === me.id && f.followeeId === target.id);
  if (index >= 0) {
    follows.splice(index, 1);
    store.save();
    return { followed: false };
  }

  follows.push({ followerId: me.id, followeeId: target.id, createdAt: U.nowISO() });
  store.save();
  return { followed: true };
}

/** 好友列表：附带最近一条会话，便于直接联系 */
function friends(me) {
  requireMe(me);
  const list = friendIds(me)
    .map((id) => U.userById(id))
    .filter(Boolean)
    .map((user) => {
      const conv = latestConversation(me.id, user.id);
      return Object.assign(U.publicUser(user, me.id), {
        conversationId: conv ? conv.id : null,
        lastAt: conv ? conv.updatedAt : null,
      });
    });
  return { friends: list };
}

/** 通知列表：只返回自己的，按 createdAt 倒序，附未读数 */
function notifications(me) {
  requireMe(me);
  const list = db()
    .notifications.filter((n) => n.userId === me.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { list, unread: list.filter((n) => !n.read).length };
}

/** 已读：不传 id 全部已读；传 id 只读自己的那条 */
function readNotifications(me, id) {
  requireMe(me);
  if (id !== undefined && id !== null && id !== '') {
    const notification = db().notifications.find((n) => n.id === String(id));
    if (!notification) throw new U.ApiError('NOT_FOUND', '通知不存在', 404);
    if (notification.userId !== me.id) {
      throw new U.ApiError('FORBIDDEN', '只能标记自己的通知', 403);
    }
    if (!notification.read) {
      notification.read = true;
      store.save();
    }
    return { ok: true };
  }

  let changed = false;
  db().notifications.forEach((n) => {
    if (n.userId === me.id && !n.read) {
      n.read = true;
      changed = true;
    }
  });
  if (changed) store.save();
  return { ok: true };
}

module.exports = { addFriend, toggleFollow, friends, notifications, readNotifications };
