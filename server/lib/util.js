'use strict';

const store = require('./store');

class ApiError extends Error {
  constructor(code, message, status) {
    super(message || code);
    this.code = code;
    this.status = status || 400;
  }
}

const nowISO = () => new Date().toISOString();
const DAY = 86400000;

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function db() {
  return store.get();
}

function userById(id) {
  return db().users.find((u) => u.id === id) || null;
}

function itemById(id) {
  return db().items.find((i) => i.id === id) || null;
}

function exchangeById(id) {
  return db().exchanges.find((e) => e.id === id) || null;
}

function conversationById(id) {
  return db().conversations.find((c) => c.id === id) || null;
}

function isVerified(user) {
  return !!user && user.verification && user.verification.status === 'verified';
}

function requireVerified(user) {
  if (!isVerified(user)) {
    throw new ApiError('NEED_VERIFY', '完成学生认证后就可以发布和交换了', 403);
  }
}

function publicUser(user, viewerId) {
  if (!user) return null;
  const viewer = viewerId ? userById(viewerId) : null;
  return {
    id: user.id,
    nickname: user.nickname,
    avatar: user.avatar,
    avatarBg: user.avatarBg,
    school: user.school,
    campus: user.campus,
    college: user.college,
    grade: user.grade,
    bio: user.bio,
    interests: user.interests || [],
    verified: isVerified(user),
    verificationStatus: user.verification ? user.verification.status : 'none',
    validUntil: user.verification ? user.verification.validUntil || null : null,
    exchangeCount: user.exchangeCount || 0,
    thanksCount: user.thanksCount || 0,
    joinedAt: user.joinedAt,
    isMe: user.id === viewerId,
    isFriend: !!(viewer && viewer.friends && viewer.friends.includes(user.id)),
    isFollowed: !!(viewer && db().follows.some((f) => f.followerId === viewerId && f.followeeId === user.id)),
    blocked: !!(viewer && viewer.blocked && viewer.blocked.includes(user.id)),
  };
}

function meView(user) {
  const base = publicUser(user, user.id);
  return Object.assign(base, {
    email: user.verification ? user.verification.email : user.email,
    realNameMasked: user.realName ? user.realName[0] + '**' : '',
    studentNoMasked: user.studentNo || '',
    verification: user.verification || { status: 'none' },
    messagePolicy: user.messagePolicy || 'all',
    blockedUsers: (user.blocked || []).map((id) => publicUser(userById(id), user.id)).filter(Boolean),
    pendingVerification: (user.verification || {}).status === 'pending',
  });
}

function itemView(item, viewerId) {
  if (!item) return null;
  const owner = userById(item.ownerId);
  const viewer = viewerId ? userById(viewerId) : null;
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    category: item.category,
    condition: item.condition,
    flaws: item.flaws,
    story: item.story,
    want: item.want,
    openToOther: item.openToOther,
    timeSlot: item.timeSlot,
    campus: item.campus,
    surprise: item.surprise,
    themeId: item.themeId,
    art: item.art,
    status: item.status,
    review: item.review,
    likes: (item.likes || []).length,
    favorites: (item.favorites || []).length,
    liked: !!(viewer && (item.likes || []).includes(viewer.id)),
    favorited: !!(viewer && (item.favorites || []).includes(viewer.id)),
    comments: (item.comments || []).map((c) => ({
      id: c.id,
      text: c.text,
      createdAt: c.createdAt,
      user: publicUser(userById(c.userId), viewerId),
    })),
    owner: publicUser(owner, viewerId),
    createdAt: item.createdAt,
    mine: !!(viewer && item.ownerId === viewer.id),
  };
}

function conversationView(conv, viewerId) {
  const otherId = conv.users.find((u) => u !== viewerId);
  const item = itemById(conv.itemId);
  const last = conv.messages[conv.messages.length - 1];
  const readAt = (conv.readBy || {})[viewerId];
  const unread = conv.messages.filter(
    (m) => m.senderId !== viewerId && m.type !== 'system' && (!readAt || m.createdAt > readAt)
  ).length;
  return {
    id: conv.id,
    user: publicUser(userById(otherId), viewerId),
    item: item ? { id: item.id, title: item.title, art: item.art, status: item.status } : null,
    preview: last ? (last.type === 'text' ? last.text : last.type === 'offer' ? '[报价卡]' : last.type === 'meet' ? '[约定卡]' : last.text) : '还没有消息',
    lastAt: conv.updatedAt,
    unread,
    muted: (conv.mutedBy || []).includes(viewerId),
    exchangeId: conv.exchangeId || null,
  };
}

function notify(userId, type, text, link) {
  if (!userId) return;
  db().notifications.unshift({
    id: uid('n'),
    userId,
    type,
    text,
    link: link || null,
    read: false,
    createdAt: nowISO(),
  });
  store.save();
}

function containsSensitive(text) {
  const words = ['代购', '出售', '价格', '转账', '微信', '加v', 'vx', '现金', '包邮'];
  const t = String(text || '').toLowerCase();
  return words.some((w) => t.includes(w));
}

module.exports = {
  ApiError,
  nowISO,
  uid,
  DAY,
  db,
  userById,
  itemById,
  exchangeById,
  conversationById,
  isVerified,
  requireVerified,
  publicUser,
  meView,
  itemView,
  conversationView,
  notify,
  containsSensitive,
};
