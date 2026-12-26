'use strict';

/**
 * OWNER: A2 — 物品/心愿/故事/广场/搜索/分类/惊喜换
 * 契约：docs/03-接口契约.md §2.2、§2.3、§2.6、§3.3
 *
 * 导出：CATEGORIES, PALETTES, feed, categories, myItems, createItem, getItem,
 *       updateItem, toggleLike, toggleFavorite, addComment, report, themes, joinTheme
 */

const store = require('../lib/store');
const U = require('../lib/util');

const DAY = 86400000;
const CAMPUSES = ['东校区', '西校区', '北校区'];

const CATEGORIES = [
  { name: '电子产品', color: '#6E8FB5' },
  { name: '书籍教材', color: '#B08A5A' },
  { name: '衣物鞋包', color: '#C08497' },
  { name: '生活用品', color: '#7FA88B' },
  { name: '运动户外', color: '#5F9EA0' },
  { name: '兴趣好物', color: '#9A86B8' },
];
const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

const PALETTES = [
  { from: '#E9D9C6', to: '#D3B393' },
  { from: '#D6E1D8', to: '#A8BFAF' },
  { from: '#DCD6E8', to: '#B7ABD3' },
  { from: '#F7E0CE', to: '#DFAF89' },
  { from: '#DCEBD8', to: '#AFCFA6' },
  { from: '#E8DCE5', to: '#C3A9C0' },
];

const REPORT_TARGETS = ['item', 'user', 'story', 'exchange'];
const EDITABLE_TEXT = ['condition', 'flaws', 'story', 'want', 'timeSlot'];

function db() {
  return store.get();
}

function len(str) {
  return Array.from(str).length;
}

function text(value, max) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, max);
}

/* ---------------- 视图与可见性 ---------------- */

function storyView(story, viewerId) {
  if (!story) return null;
  const likes = story.likes || [];
  return {
    id: story.id,
    type: 'story',
    title: story.title,
    content: story.content,
    mood: story.mood,
    art: story.art,
    likes: likes.length,
    liked: !!viewerId && likes.includes(viewerId),
    comments: (story.comments || []).map((c) => ({
      id: c.id,
      text: c.text,
      createdAt: c.createdAt,
      user: U.publicUser(U.userById(c.userId), viewerId),
    })),
    user: U.publicUser(U.userById(story.userId), viewerId),
    exchangeId: story.exchangeId || null,
    createdAt: story.createdAt,
  };
}

/** 物主下架(status=hidden)与审核下架(review=hidden)对所有人生效；pending 仅物主可见 */
function isVisible(item, viewerId) {
  if (!item) return false;
  if (item.status === 'hidden' || item.review === 'hidden') return false;
  if (item.review === 'pending') return !!viewerId && item.ownerId === viewerId;
  return true;
}

function feedPool() {
  return db().items.filter(
    (i) => i.review === 'approved' && i.status !== 'exchanged' && i.status !== 'hidden'
  );
}

function matchText(item, q) {
  return [item.title, item.story, item.want, item.category, item.condition]
    .some((field) => String(field || '').toLowerCase().includes(q));
}

function score(item) {
  return (item.likes || []).length * 2 + (item.comments || []).length * 3;
}

function byLatest(a, b) {
  return String(b.createdAt).localeCompare(String(a.createdAt));
}

function sorter(sort) {
  if (sort === 'popular') {
    return (a, b) => score(b) - score(a) || byLatest(a, b);
  }
  if (sort === 'wish') {
    return (a, b) => {
      const rank = (i) => (i.kind === 'wish' ? 0 : 1);
      return rank(a) - rank(b) || score(b) - score(a) || byLatest(a, b);
    };
  }
  return byLatest;
}

/* ---------------- 广场 ---------------- */

function computeStats() {
  const d = db();
  const weekAgo = Date.now() - 7 * DAY;
  const weeklyHappy = d.exchanges.filter((e) => {
    if (e.status !== 'completed' || !e.completedAt) return false;
    if (new Date(e.completedAt).getTime() < weekAgo) return false;
    return Object.keys(e.feedbacks || {}).length > 0;
  }).length;
  return {
    weeklyHappy,
    verifiedUsers: d.users.filter((u) => U.isVerified(u)).length,
    totalItems: d.items.filter((i) => i.kind === 'item' && i.review === 'approved').length,
    completed: d.exchanges.filter((e) => e.status === 'completed').length,
  };
}

function feed(viewerId, query) {
  const q = query || {};
  const tab = ['items', 'wishes', 'stories', 'recommend'].includes(q.tab) ? q.tab : 'recommend';
  const keyword = String(q.q || '').trim().toLowerCase();
  const sort = ['latest', 'popular', 'wish'].includes(q.sort) ? q.sort : 'latest';

  const pool = feedPool()
    .filter((i) => !q.category || i.category === q.category)
    .filter((i) => !q.campus || i.campus === q.campus)
    .filter((i) => !keyword || matchText(i, keyword))
    .sort(sorter(sort));

  let stories = db().stories.filter((s) => s.review === 'approved');
  if (keyword) {
    stories = stories.filter((s) =>
      [s.title, s.content, s.mood].some((f) => String(f || '').toLowerCase().includes(keyword))
    );
  }
  stories = stories.slice().sort(byLatest);
  const storyTotal = stories.length;

  const itemEntry = (i) => ({ type: i.kind, data: U.itemView(i, viewerId) });
  const storyEntry = (s) => ({ type: 'story', data: storyView(s, viewerId) });

  let entries;
  if (tab === 'stories') {
    entries = stories.map(storyEntry);
  } else if (tab === 'items' || tab === 'wishes') {
    const kind = tab === 'items' ? 'item' : 'wish';
    entries = pool.filter((i) => i.kind === kind).map(itemEntry);
  } else {
    entries = [];
    const queue = pool.slice();
    const remaining = stories;
    let cursor = 0;
    while (cursor < queue.length) {
      queue.slice(cursor, cursor + 5).forEach((i) => entries.push(itemEntry(i)));
      cursor += 5;
      if (remaining.length) entries.push(storyEntry(remaining.shift()));
    }
    while (remaining.length) entries.push(storyEntry(remaining.shift()));
  }

  const totals = {
    items: pool.filter((i) => i.kind === 'item').length,
    wishes: pool.filter((i) => i.kind === 'wish').length,
    stories: storyTotal,
    all: pool.length,
  };

  return { entries, totals, stats: computeStats() };
}

function categories() {
  const pool = feedPool();
  return {
    categories: CATEGORIES.map((c) => ({
      name: c.name,
      color: c.color,
      count: pool.filter((i) => i.category === c.name).length,
    })),
  };
}

/* ---------------- 物品 / 心愿 ---------------- */

function myItems(user, query) {
  const kind = (query || {}).kind;
  let list = db().items.filter((i) => i.ownerId === user.id);
  if (kind === 'item' || kind === 'wish') list = list.filter((i) => i.kind === kind);
  list.sort(byLatest);
  return { items: list.map((i) => U.itemView(i, user.id)) };
}

function normalizeArt(art, kind) {
  const fallbackEmoji = kind === 'wish' ? '🌟' : '📦';
  const base = { emoji: fallbackEmoji, from: PALETTES[0].from, to: PALETTES[0].to };
  if (!art || typeof art !== 'object') return base;
  const palette = PALETTES.find(
    (p) => p.from.toLowerCase() === String(art.from || '').trim().toLowerCase()
  );
  if (!palette) return base;
  const emoji = String(art.emoji || '').trim() || fallbackEmoji;
  return { emoji: emoji.slice(0, 8), from: palette.from, to: palette.to };
}

function notifyWishMatch(user, item) {
  const owners = [];
  db().items.forEach((other) => {
    if (other.ownerId === user.id) return;
    if (other.kind !== 'item') return;
    if (other.category !== item.category) return;
    if (other.status !== 'available') return;
    if (other.review !== 'approved') return;
    if (owners.includes(other.ownerId)) return;
    owners.push(other.ownerId);
  });
  owners.slice(0, 5).forEach((ownerId) => {
    U.notify(
      ownerId,
      'wishMatch',
      `有同学发布心愿「${item.title}」，和你发布的物品可能匹配`,
      { page: 'item', id: item.id }
    );
  });
}

function createItem(user, body) {
  U.requireVerified(user);
  const input = body || {};

  let kind = 'item';
  if (input.kind !== undefined && input.kind !== '') {
    if (input.kind !== 'item' && input.kind !== 'wish') {
      throw new U.ApiError('VALIDATION', 'kind 只能是 item 或 wish', 400);
    }
    kind = input.kind;
  }

  const title = text(input.title, 60);
  if (len(title) < 2 || len(title) > 30) {
    throw new U.ApiError('VALIDATION', '标题需要 2–30 个字', 400);
  }

  const category = text(input.category, 20);
  if (!CATEGORY_NAMES.includes(category)) {
    throw new U.ApiError('VALIDATION', '请选择有效分类', 400);
  }

  const campus = CAMPUSES.includes(input.campus) ? input.campus : user.campus || '东校区';
  const story = text(input.story, 400);
  const want = text(input.want, 150);

  const item = {
    id: U.uid('i'),
    kind,
    ownerId: user.id,
    title,
    category,
    condition: text(input.condition, 20) || '9成新',
    flaws: text(input.flaws, 120),
    story,
    want,
    openToOther: input.openToOther === undefined ? true : !!input.openToOther,
    timeSlot: text(input.timeSlot, 40) || '工作日下午 / 周末上午',
    campus,
    surprise: !!input.surprise,
    themeId: null,
    art: normalizeArt(input.art, kind),
    status: 'available',
    review: U.containsSensitive(`${title} ${story} ${want}`) ? 'pending' : 'approved',
    likes: [],
    favorites: [],
    comments: [],
    reportCount: 0,
    createdAt: U.nowISO(),
  };

  if (input.themeId) {
    const theme = db().themes.find((t) => t.id === input.themeId);
    if (!theme) throw new U.ApiError('VALIDATION', '主题不存在', 400);
    item.themeId = theme.id;
    item.surprise = true;
    theme.joins = (theme.joins || 0) + 1;
  }

  db().items.push(item);
  if (kind === 'wish' && item.review === 'approved') notifyWishMatch(user, item);
  store.save();

  return { item: U.itemView(item, user.id), review: item.review };
}

function getItem(id, viewerId) {
  const item = U.itemById(id);
  if (!isVisible(item, viewerId)) throw new U.ApiError('NOT_FOUND', '物品不存在或已下架', 404);

  const related = db()
    .items.filter(
      (i) =>
        i.id !== item.id &&
        i.category === item.category &&
        i.review === 'approved' &&
        i.status !== 'exchanged' &&
        i.status !== 'hidden'
    )
    .sort(byLatest)
    .slice(0, 4)
    .map((i) => U.itemView(i, viewerId));

  return { item: U.itemView(item, viewerId), related };
}

function updateItem(user, id, body) {
  const item = U.itemById(id);
  if (!item) throw new U.ApiError('NOT_FOUND', '物品不存在', 404);
  if (item.ownerId !== user.id) throw new U.ApiError('FORBIDDEN', '只能修改自己发布的物品', 403);

  const input = body || {};
  let touched = false;

  if (input.title !== undefined) {
    const title = text(input.title, 60);
    if (len(title) < 2 || len(title) > 30) {
      throw new U.ApiError('VALIDATION', '标题需要 2–30 个字', 400);
    }
    item.title = title;
    touched = true;
  }

  if (input.category !== undefined) {
    const category = text(input.category, 20);
    if (!CATEGORY_NAMES.includes(category)) {
      throw new U.ApiError('VALIDATION', '请选择有效分类', 400);
    }
    item.category = category;
    touched = true;
  }

  if (input.status !== undefined) {
    if (input.status !== 'available' && input.status !== 'hidden') {
      throw new U.ApiError('VALIDATION', 'status 只能改为 available 或 hidden', 400);
    }
    item.status = input.status;
    touched = true;
  }

  EDITABLE_TEXT.forEach((field) => {
    if (input[field] === undefined) return;
    item[field] = text(input[field], field === 'story' ? 400 : 150);
    touched = true;
  });

  if (input.openToOther !== undefined) {
    item.openToOther = !!input.openToOther;
    touched = true;
  }

  if (input.campus !== undefined) {
    if (!CAMPUSES.includes(input.campus)) {
      throw new U.ApiError('VALIDATION', '校区不在可选范围内', 400);
    }
    item.campus = input.campus;
    touched = true;
  }

  if (input.art !== undefined) {
    item.art = normalizeArt(input.art, item.kind);
    touched = true;
  }

  if (!touched) throw new U.ApiError('VALIDATION', '没有可更新的字段', 400);

  if (item.review !== 'hidden' && U.containsSensitive(`${item.title} ${item.story} ${item.want}`)) {
    item.review = 'pending';
  }

  store.save();
  return { item: U.itemView(item, user.id) };
}

/* ---------------- 互动 ---------------- */

function toggleLike(user, id) {
  const item = U.itemById(id);
  if (!isVisible(item, user.id)) throw new U.ApiError('NOT_FOUND', '物品不存在或已下架', 404);

  item.likes = item.likes || [];
  const idx = item.likes.indexOf(user.id);
  const liked = idx < 0;
  if (liked) item.likes.push(user.id);
  else item.likes.splice(idx, 1);
  store.save();

  if (liked && item.ownerId !== user.id) {
    U.notify(item.ownerId, 'like', `${user.nickname} 赞了你的「${item.title}」`, {
      page: 'item',
      id: item.id,
    });
  }
  return { liked, likes: item.likes.length };
}

function toggleFavorite(user, id) {
  const item = U.itemById(id);
  if (!isVisible(item, user.id)) throw new U.ApiError('NOT_FOUND', '物品不存在或已下架', 404);

  item.favorites = item.favorites || [];
  const idx = item.favorites.indexOf(user.id);
  const favorited = idx < 0;
  if (favorited) item.favorites.push(user.id);
  else item.favorites.splice(idx, 1);
  store.save();
  return { favorited, favorites: item.favorites.length };
}

function addComment(user, id, body) {
  const item = U.itemById(id);
  if (!isVisible(item, user.id)) throw new U.ApiError('NOT_FOUND', '物品不存在或已下架', 404);

  const content = text((body || {}).text, 200);
  if (!content) throw new U.ApiError('VALIDATION', '评论内容不能为空', 400);
  if (len(content) > 120) throw new U.ApiError('VALIDATION', '评论最多 120 个字', 400);

  const comment = { id: U.uid('cm'), userId: user.id, text: content, createdAt: U.nowISO() };
  item.comments = item.comments || [];
  item.comments.push(comment);
  store.save();

  if (item.ownerId !== user.id) {
    U.notify(item.ownerId, 'comment', `${user.nickname} 评论了你的「${item.title}」：${content}`, {
      page: 'item',
      id: item.id,
    });
  }

  return {
    comment: {
      id: comment.id,
      text: comment.text,
      createdAt: comment.createdAt,
      user: U.publicUser(user, user.id),
    },
  };
}

function report(user, body) {
  const input = body || {};
  const targetType = text(input.targetType, 12);
  if (!REPORT_TARGETS.includes(targetType)) {
    throw new U.ApiError('VALIDATION', '举报对象类型不合法', 400);
  }

  const targetId = text(input.targetId, 40);
  if (!targetId) throw new U.ApiError('VALIDATION', '缺少举报对象', 400);

  const reason = text(input.reason, 40);
  if (!reason) throw new U.ApiError('VALIDATION', '请填写举报原因', 400);

  let targetLabel = '';
  let item = null;
  if (targetType === 'item') {
    item = U.itemById(targetId);
    if (!item) throw new U.ApiError('NOT_FOUND', '举报对象不存在', 404);
    targetLabel = item.title;
  } else if (targetType === 'user') {
    const target = U.userById(targetId);
    if (!target) throw new U.ApiError('NOT_FOUND', '举报对象不存在', 404);
    targetLabel = target.nickname;
  } else if (targetType === 'story') {
    const story = db().stories.find((s) => s.id === targetId);
    if (!story) throw new U.ApiError('NOT_FOUND', '举报对象不存在', 404);
    targetLabel = story.title;
  } else {
    const exchange = U.exchangeById(targetId);
    if (!exchange) throw new U.ApiError('NOT_FOUND', '举报对象不存在', 404);
    targetLabel = exchange.id;
  }

  const record = {
    id: U.uid('r'),
    reporterId: user.id,
    targetType,
    targetId,
    targetLabel,
    reason,
    detail: text(input.detail, 200),
    status: 'open',
    resolution: null,
    exchangeId: input.exchangeId || null,
    createdAt: U.nowISO(),
    resolvedAt: null,
  };
  db().reports.unshift(record);

  if (item) {
    item.reportCount = (item.reportCount || 0) + 1;
    if (item.reportCount >= 2) item.review = 'pending';
  }
  store.save();
  return { report: record };
}

/* ---------------- 惊喜换主题 ---------------- */

function themeView(theme, viewerId) {
  const mine = viewerId
    ? db().items.filter((i) => i.ownerId === viewerId && i.themeId === theme.id)
    : [];
  return {
    id: theme.id,
    name: theme.name,
    emoji: theme.emoji,
    desc: theme.desc,
    rule: theme.rule,
    color: theme.color,
    joins: theme.joins || 0,
    deadline: theme.deadline,
    joinedByMe: mine.length > 0,
    mine: mine.map((i) => U.itemView(i, viewerId)),
  };
}

function themes(viewerId) {
  return { themes: db().themes.map((t) => themeView(t, viewerId)) };
}

function joinTheme(user, id, body) {
  U.requireVerified(user);
  const theme = db().themes.find((t) => t.id === id);
  if (!theme) throw new U.ApiError('NOT_FOUND', '主题不存在', 404);

  const itemId = text((body || {}).itemId, 40);
  let item = null;
  if (itemId) {
    item = U.itemById(itemId);
    if (!item) throw new U.ApiError('NOT_FOUND', '物品不存在', 404);
    if (item.ownerId !== user.id) throw new U.ApiError('FORBIDDEN', '只能用自己的物品参与主题', 403);
    if (item.themeId === theme.id) {
      return { theme: themeView(theme, user.id), item: U.itemView(item, user.id) };
    }
    item.themeId = theme.id;
    item.surprise = true;
  }

  theme.joins = (theme.joins || 0) + 1;
  store.save();
  return { theme: themeView(theme, user.id), item: item ? U.itemView(item, user.id) : null };
}

module.exports = {
  CATEGORIES,
  PALETTES,
  feed,
  categories,
  myItems,
  createItem,
  getItem,
  updateItem,
  toggleLike,
  toggleFavorite,
  addComment,
  report,
  themes,
  joinTheme,
};
