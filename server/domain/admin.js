'use strict';

/**
 * OWNER: A7 — 管理后台领域逻辑
 * 认证审核、内容审核、举报处置、交换异常处置、指标看板、审计日志、演示数据重置。
 *
 * 约束（见 AGENT_TASK.md / docs/03-接口契约.md §3.6）：
 *  - 管理端可读全部集合；
 *  - 写操作仅限 users.verification、items.review、exchanges.status（异常处置）、
 *    reports、auditLogs、adminTokens（登录）；
 *  - 不修改物品正文、不修改交换快照、不向 C 端接口增加任何东西。
 */

const store = require('../lib/store');
const U = require('../lib/util');

const { ApiError, nowISO, uid, DAY } = U;

// ---------------------------------------------------------------------------
// 内部工具
// ---------------------------------------------------------------------------

function db() {
  return store.get();
}

function adminPassword() {
  return process.env.MCC_ADMIN_PASSWORD || 'nanshan2026';
}

function reseedAllowed() {
  return process.env.MCC_ALLOW_RESEED !== '0';
}

function audit(action, detail, actor) {
  const d = db();
  d.auditLogs = Array.isArray(d.auditLogs) ? d.auditLogs : [];
  d.auditLogs.unshift({
    id: uid('al'),
    at: nowISO(),
    admin: actor || 'admin',
    action,
    detail: detail || {},
  });
  store.save();
}

function round100(n, total) {
  if (!total) return 0;
  return Math.round((n / total) * 100);
}

function dayLabel(date) {
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}

function utcDayStart(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function isOpenReportForExchange(reports, exchangeId) {
  return reports.some(
    (r) =>
      r.status === 'open' &&
      (r.exchangeId === exchangeId ||
        (r.targetType === 'exchange' && r.targetId === exchangeId))
  );
}

// ---------------------------------------------------------------------------
// 登录
// ---------------------------------------------------------------------------

function login(body) {
  const password = body && body.password;
  if (typeof password !== 'string' || password !== adminPassword()) {
    throw new ApiError('UNAUTHENTICATED', '管理口令不正确', 401);
  }
  const d = db();
  d.adminTokens = Array.isArray(d.adminTokens) ? d.adminTokens : [];
  const token = uid('at');
  d.adminTokens.push({ token, createdAt: nowISO() });
  store.save();
  return {
    token,
    admin: {
      name: '南山大学 · 试点管理员',
      school: '南山大学',
      demoMode: reseedAllowed(),
    },
  };
}

// ---------------------------------------------------------------------------
// 概览指标
// ---------------------------------------------------------------------------

function overview() {
  const d = db();
  const users = d.users || [];
  const items = d.items || [];
  const reports = d.reports || [];
  const exchanges = d.exchanges || [];
  const conversations = d.conversations || [];
  const stories = d.stories || [];

  const verifiedUsers = users.filter((u) => U.isVerified(u));
  const pendingVerifications = users.filter(
    (u) => (u.verification || {}).status === 'pending'
  );
  const pendingItems = items.filter((i) => i.review === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const abnormalExchanges = exchanges.filter((e) => e.status === 'abnormal');

  // 近 7 天日期桶（含今天，UTC，与 ISO 种子口径一致）
  const today = utcDayStart(new Date());
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    days.push(new Date(today.getTime() - i * DAY));
  }
  const series = days.map((day) => {
    const start = day.getTime();
    const end = start + DAY;
    return {
      label: dayLabel(day),
      value: exchanges.filter((e) => {
        if (e.status !== 'completed' || !e.completedAt) return false;
        const t = new Date(e.completedAt).getTime();
        return t >= start && t < end;
      }).length,
    };
  });

  // 本周愉快交换：近 7 天 completed，至少一方 feedback，且无关联 open 举报
  const weekAgo = Date.now() - 7 * DAY;
  const happyExchanges = exchanges.filter((e) => {
    if (e.status !== 'completed' || !e.completedAt) return false;
    if (new Date(e.completedAt).getTime() < weekAgo) return false;
    const feedbacks = e.feedbacks || {};
    const hasFeedback = Object.keys(feedbacks).some(
      (uidKey) => feedbacks[uidKey] && feedbacks[uidKey].at
    );
    if (!hasFeedback) return false;
    if (isOpenReportForExchange(reports, e.id)) return false;
    return true;
  });

  // 漏斗
  const userById = (id) => U.userById(id);
  const verifiedOwnersWithItem = new Set(
    items.filter((it) => userById(it.ownerId) && U.isVerified(userById(it.ownerId))).map((it) => it.ownerId)
  );
  const consultedItemIds = new Set(
    conversations.map((c) => c.itemId).filter(Boolean)
  );
  const conversationsWithExchange = new Set(
    conversations.filter((c) => c.exchangeId).map((c) => c.id)
  );
  const completedExchanges = exchanges.filter((e) => e.status === 'completed');
  const thankedExchanges = completedExchanges.filter((e) => {
    const fb = e.feedbacks || {};
    return Object.keys(fb).length > 0;
  });

  const funnel = [
    { label: '学生认证通过', value: verifiedUsers.length },
    { label: '认证后发布闲置', value: verifiedOwnersWithItem.size },
    { label: '物品收到咨询', value: consultedItemIds.size },
    { label: '聊天转为交换单', value: conversationsWithExchange.size },
    { label: '完成交换', value: completedExchanges.length },
    { label: '留下感谢', value: thankedExchanges.length },
  ];

  // 8 项转化率（口径严格按 AGENT_TASK §4）
  const regularItems = items.filter((i) => i.kind !== 'wish');
  const consultedRegular = regularItems.filter((i) => consultedItemIds.has(i.id));

  const confirmedCount = exchanges.filter((e) => e.status === 'confirmed').length;
  const activeLikeCompleted = completedExchanges.length + confirmedCount + abnormalExchanges.length;

  const friendAfterCount = completedExchanges.filter((e) => {
    const a = userById(e.requesterId);
    const b = userById(e.responderId);
    return (
      a &&
      b &&
      (a.friends || []).includes(b.id) &&
      (b.friends || []).includes(a.id)
    );
  }).length;

  // 复换率：≥2 物品（含心愿）或 ≥2 completed 的用户 / 有物品或交换的用户
  const itemCountByOwner = new Map();
  items.forEach((it) => {
    itemCountByOwner.set(it.ownerId, (itemCountByOwner.get(it.ownerId) || 0) + 1);
  });
  const completedCountByUser = new Map();
  completedExchanges.forEach((e) => {
    [e.requesterId, e.responderId].forEach((id) => {
      completedCountByUser.set(id, (completedCountByUser.get(id) || 0) + 1);
    });
  });
  const engagedUsers = new Set([...itemCountByOwner.keys()]);
  exchanges.forEach((e) => {
    engagedUsers.add(e.requesterId);
    engagedUsers.add(e.responderId);
  });
  const repeatUsers = [...engagedUsers].filter((id) => {
    const itemN = itemCountByOwner.get(id) || 0;
    const doneN = completedCountByUser.get(id) || 0;
    return itemN >= 2 || doneN >= 2;
  });

  const rates = [
    {
      label: '认证后发布率',
      value: round100(verifiedOwnersWithItem.size, verifiedUsers.length),
      hint: '认证用户中发布过物品的比例',
    },
    {
      label: '物品咨询率',
      value: round100(consultedRegular.length, regularItems.length),
      hint: '闲置收到过有效咨询的比例',
    },
    {
      label: '聊天到交换转化',
      value: round100(exchanges.length, conversations.length),
      hint: '会话中产生交换单的比例',
    },
    {
      label: '确认到完成',
      value: round100(completedExchanges.length, activeLikeCompleted),
      hint: '确认后实际完成的比例',
    },
    {
      label: '感谢率',
      value: round100(thankedExchanges.length, completedExchanges.length),
      hint: '完成交换后留下感谢卡的比例',
    },
    {
      label: '交换后成为好友',
      value: round100(friendAfterCount, completedExchanges.length),
      hint: '完成交换后建立好友关系的比例',
    },
    {
      label: '再次发布/复换',
      value: round100(repeatUsers.length, engagedUsers.size),
      hint: '有两次以上物品或交换的用户比例',
    },
    {
      label: '投诉率',
      value: round100(reports.length, exchanges.length),
      hint: '举报量相对交换量',
    },
  ];

  // 待办明细（概览页直接展示）
  const pendingVerifView = pendingVerifications
    .slice()
    .sort((a, b) =>
      String((b.verification || {}).submittedAt || '').localeCompare(
        String((a.verification || {}).submittedAt || '')
      )
    )
    .map((u) => ({
      userId: u.id,
      nickname: u.nickname,
      avatar: u.avatar,
      college: u.college,
      grade: u.grade,
      campus: u.campus,
      submittedAt: (u.verification || {}).submittedAt || null,
      material: (u.verification || {}).material || '',
      email: (u.verification || {}).email || u.email || '',
    }));

  const pendingItemView = pendingItems
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .map((i) => {
      const owner = userById(i.ownerId);
      return {
        id: i.id,
        title: i.title,
        owner: owner ? owner.nickname : '未知用户',
        category: i.category,
        createdAt: i.createdAt,
        reportCount: i.reportCount || 0,
      };
    });

  return {
    northStar: {
      value: happyExchanges.length,
      label: '本周愉快交换',
      desc: '已完成、无有效投诉，且至少一方留下感谢',
    },
    series,
    queue: {
      verifications: pendingVerifications.length,
      items: pendingItems.length,
      reports: openReports.length,
      abnormal: abnormalExchanges.length,
    },
    totals: {
      users: users.length,
      verifiedUsers: verifiedUsers.length,
      items: regularItems.length,
      wishes: items.filter((i) => i.kind === 'wish').length,
      stories: stories.length,
      conversations: conversations.length,
      exchanges: exchanges.length,
      completed: completedExchanges.length,
      reports: reports.length,
    },
    funnel,
    rates,
    pending: {
      verifications: pendingVerifView,
      items: pendingItemView,
    },
  };
}

// ---------------------------------------------------------------------------
// 认证审核
// ---------------------------------------------------------------------------

function verificationView(u) {
  return {
    userId: u.id,
    nickname: u.nickname,
    avatar: u.avatar,
    avatarBg: u.avatarBg,
    realName: u.realName || '',
    studentNo: u.studentNo || '',
    college: u.college || '',
    grade: u.grade || '',
    campus: u.campus || '',
    school: u.school || '',
    joinedAt: u.joinedAt || null,
    verification: u.verification || { status: 'none' },
  };
}

function listVerifications(query) {
  const status = (query && query.status) || 'pending';
  const allowed = ['pending', 'verified', 'rejected', 'all'];
  if (!allowed.includes(status)) {
    throw new ApiError('VALIDATION', `status 仅支持 ${allowed.join('|')}`);
  }
  let list = db().users.slice();
  if (status !== 'all') {
    list = list.filter((u) => (u.verification || {}).status === status);
  }
  list.sort((a, b) =>
    String((b.verification || {}).submittedAt || b.joinedAt || '').localeCompare(
      String((a.verification || {}).submittedAt || a.joinedAt || '')
    )
  );
  return { list: list.map(verificationView) };
}

function reviewVerification(userId, body, actor) {
  const user = U.userById(userId);
  if (!user) throw new ApiError('NOT_FOUND', '用户不存在', 404);

  const approve = body && body.approve;
  const reason = body && typeof body.reason === 'string' ? body.reason.trim() : '';
  const verification = user.verification || {};

  if (approve === undefined || approve === null || typeof approve !== 'boolean') {
    throw new ApiError('VALIDATION', 'approve 必须为 true 或 false');
  }
  if (verification.status !== 'pending') {
    throw new ApiError('CONFLICT_STATE', '该用户当前不在待审核状态', 409);
  }
  if (!approve && !reason) {
    throw new ApiError('VALIDATION', '驳回认证时必须填写理由');
  }

  const reviewedAt = nowISO();
  if (approve) {
    const valid = new Date();
    valid.setUTCFullYear(valid.getUTCFullYear() + 1);
    user.verification = Object.assign({}, verification, {
      status: 'verified',
      reviewedAt,
      validUntil: valid.toISOString().slice(0, 10),
      reason: null,
    });
    U.notify(
      user.id,
      'system',
      '你的学生认证已通过，现在可以发布闲置、发起聊天与交换啦',
      { page: 'verify', id: user.id }
    );
    audit('verification.approve', { userId, nickname: user.nickname }, actor);
  } else {
    user.verification = Object.assign({}, verification, {
      status: 'rejected',
      reviewedAt,
      reason,
    });
    U.notify(
      user.id,
      'system',
      `你的学生认证未通过：${reason}。修改材料后可以重新提交`,
      { page: 'verify', id: user.id }
    );
    audit('verification.reject', { userId, nickname: user.nickname, reason }, actor);
  }

  store.save();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 内容审核
// ---------------------------------------------------------------------------

function adminItemView(i) {
  const owner = U.userById(i.ownerId);
  return {
    id: i.id,
    title: i.title,
    kind: i.kind || 'item',
    category: i.category,
    condition: i.condition || '',
    flaws: i.flaws || '',
    story: i.story || '',
    want: i.want || '',
    art: i.art || null,
    status: i.status,
    review: i.review || 'approved',
    reportCount: i.reportCount || 0,
    createdAt: i.createdAt,
    campus: i.campus || '',
    owner: owner ? owner.nickname : '未知用户',
    ownerId: i.ownerId,
  };
}

function listItems(query) {
  const review = (query && query.review) || 'all';
  const allowed = ['pending', 'approved', 'hidden', 'all'];
  if (!allowed.includes(review)) {
    throw new ApiError('VALIDATION', `review 仅支持 ${allowed.join('|')}`);
  }
  let list = db().items.slice();
  if (review !== 'all') list = list.filter((i) => (i.review || 'approved') === review);
  list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { list: list.map(adminItemView) };
}

function reviewItem(itemId, body, actor) {
  const item = U.itemById(itemId);
  if (!item) throw new ApiError('NOT_FOUND', '物品不存在', 404);

  const action = body && body.action;
  const reason = body && typeof body.reason === 'string' ? body.reason.trim() : '';
  const map = { approve: 'approved', hide: 'hidden', pending: 'pending' };
  if (!map[action]) {
    throw new ApiError('VALIDATION', "action 仅支持 'approve' | 'hide' | 'pending'");
  }

  const before = item.review || 'approved';
  item.review = map[action];

  if (action === 'hide') {
    U.notify(
      item.ownerId,
      'system',
      `你的物品「${item.title}」已被平台下架${reason ? `：${reason}` : '，如有疑问请联系管理员'}`,
      { page: 'item', id: item.id }
    );
    audit('item.hide', { itemId, title: item.title, reason }, actor);
  } else if (action === 'pending') {
    U.notify(
      item.ownerId,
      'system',
      `你的物品「${item.title}」已退回待审核${reason ? `：${reason}` : ''}`,
      { page: 'item', id: item.id }
    );
    audit('item.return-pending', { itemId, title: item.title, reason }, actor);
  } else {
    audit('item.approve', { itemId, title: item.title, before }, actor);
  }

  store.save();
  return { ok: true, review: item.review };
}

// ---------------------------------------------------------------------------
// 举报处理
// ---------------------------------------------------------------------------

function reportView(r) {
  const reporter = U.userById(r.reporterId);
  return {
    ...r,
    reporter: reporter ? reporter.nickname : '未知用户',
    target: r.targetLabel || '',
  };
}

function listReports(query) {
  const status = (query && query.status) || 'open';
  const allowed = ['open', 'resolved', 'all'];
  if (!allowed.includes(status)) {
    throw new ApiError('VALIDATION', `status 仅支持 ${allowed.join('|')}`);
  }
  let list = db().reports.slice();
  if (status !== 'all') list = list.filter((r) => r.status === status);
  list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { list: list.map(reportView) };
}

function resolveReport(reportId, body, actor) {
  const report = db().reports.find((r) => r.id === reportId);
  if (!report) throw new ApiError('NOT_FOUND', '举报不存在', 404);
  if (report.status === 'resolved') {
    throw new ApiError('CONFLICT_STATE', '该举报已处置', 409);
  }

  const resolution = body && typeof body.resolution === 'string' ? body.resolution.trim() : '';
  const action = (body && body.action) || 'none';
  const allowedActions = ['hideItem', 'warnUser', 'none'];
  if (!resolution) throw new ApiError('VALIDATION', '请填写处置结果说明');
  if (!allowedActions.includes(action)) {
    throw new ApiError('VALIDATION', `action 仅支持 ${allowedActions.join('|')}`);
  }

  let affected = null;

  if (action === 'hideItem') {
    if (report.targetType === 'item') {
      const item = U.itemById(report.targetId);
      if (item) {
        item.review = 'hidden';
        affected = { type: 'item', id: item.id, review: item.review };
        U.notify(
          item.ownerId,
          'system',
          `你的物品「${item.title}」因举报核实已被下架：${resolution}`,
          { page: 'item', id: item.id }
        );
      }
    }
  } else if (action === 'warnUser') {
    // 警告对象：用户举报取被举报人；物品举报取物主；交换举报取发起方
    let warnId = null;
    if (report.targetType === 'user') warnId = report.targetId;
    else if (report.targetType === 'item') {
      const item = U.itemById(report.targetId);
      warnId = item ? item.ownerId : null;
    } else if (report.targetType === 'exchange' && report.exchangeId) {
      const ex = U.exchangeById(report.exchangeId);
      if (ex) warnId = ex.requesterId;
    }
    if (warnId) {
      U.notify(warnId, 'system', `平台提醒：你的行为因举报被核实，请注意遵守社区公约。${resolution}`, null);
      affected = { type: 'user', id: warnId, warned: true };
    }
  }

  report.status = 'resolved';
  report.resolution = resolution;
  report.resolveAction = action;
  report.resolvedAt = nowISO();

  audit(
    'report.resolve',
    {
      reportId,
      action,
      resolution,
      targetType: report.targetType,
      targetId: report.targetId,
      affected,
    },
    actor
  );
  store.save();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 交换异常
// ---------------------------------------------------------------------------

function adminExchangeView(e) {
  const requester = U.userById(e.requesterId);
  const responder = U.userById(e.responderId);
  const feedbacks = e.feedbacks || {};
  return {
    id: e.id,
    status: e.status,
    meetTime: e.meetTime || '',
    meetPlace: e.meetPlace || '',
    createdAt: e.createdAt,
    completedAt: e.completedAt || null,
    abnormalReason: e.abnormalReason || null,
    requester: {
      id: e.requesterId,
      nickname: requester ? requester.nickname : '未知用户',
      phone: (requester && requester.phone) || '',
    },
    responder: {
      id: e.responderId,
      nickname: responder ? responder.nickname : '未知用户',
      phone: (responder && responder.phone) || '',
    },
    snapshot: e.snapshot || {},
    timeline: e.timeline || [],
    feedbackCount: Object.keys(feedbacks).filter((k) => feedbacks[k]).length,
  };
}

function listExchanges(query) {
  const status = (query && query.status) || 'abnormal';
  if (status !== 'abnormal' && status !== 'all') {
    throw new ApiError('VALIDATION', "status 仅支持 'abnormal' | 'all'");
  }
  let list = db().exchanges.slice();
  if (status === 'abnormal') list = list.filter((e) => e.status === 'abnormal');
  list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { list: list.map(adminExchangeView) };
}

function appendTimeline(exchange, text) {
  exchange.timeline = Array.isArray(exchange.timeline) ? exchange.timeline : [];
  exchange.timeline.push({ at: nowISO(), text, actorId: 'admin' });
}

function restoreReservedItem(itemId) {
  const item = U.itemById(itemId);
  // 只有仍处于 reserved 的物品才恢复 available；exchanged 等状态绝不回改
  if (item && item.status === 'reserved') {
    item.status = 'available';
    return { id: item.id, restored: true };
  }
  return item ? { id: item.id, restored: false, status: item.status } : null;
}

function markItemExchanged(itemId) {
  const item = U.itemById(itemId);
  if (item && item.status !== 'exchanged') {
    item.status = 'exchanged';
    return { id: item.id, exchanged: true };
  }
  return item ? { id: item.id, exchanged: false, status: item.status } : null;
}

function resolveExchange(exchangeId, body, actor) {
  const exchange = U.exchangeById(exchangeId);
  if (!exchange) throw new ApiError('NOT_FOUND', '交换单不存在', 404);

  const action = body && body.action;
  const resolution = body && typeof body.resolution === 'string' ? body.resolution.trim() : '';
  if (!['cancel', 'complete'].includes(action)) {
    throw new ApiError('VALIDATION', "action 仅支持 'cancel' | 'complete'");
  }
  if (!resolution) throw new ApiError('VALIDATION', '请填写处置说明');
  if (exchange.status === 'cancelled' || exchange.status === 'completed') {
    throw new ApiError('CONFLICT_STATE', '该交换单已终结，不能重复处置', 409);
  }

  const linkedItemIds = [exchange.itemId, exchange.offerItemId].filter(Boolean);
  const itemResults = [];

  if (action === 'cancel') {
    exchange.status = 'cancelled';
    linkedItemIds.forEach((id) => {
      const r = restoreReservedItem(id);
      if (r) itemResults.push(r);
    });
    appendTimeline(exchange, `平台管理员取消了异常交换：${resolution}`);
    [exchange.requesterId, exchange.responderId].forEach((uidKey) => {
      U.notify(
        uidKey,
        'exchange',
        `交换单 ${exchange.id} 经平台介入已取消：${resolution}。物品已按状态恢复`,
        { page: 'exchange', id: exchange.id }
      );
    });
    audit(
      'exchange.cancel',
      { exchangeId, resolution, items: itemResults },
      actor
    );
  } else {
    exchange.status = 'completed';
    if (!exchange.completedAt) exchange.completedAt = nowISO();
    linkedItemIds.forEach((id) => {
      const r = markItemExchanged(id);
      if (r) itemResults.push(r);
    });
    appendTimeline(exchange, `平台管理员标记交换完成：${resolution}`);
    [exchange.requesterId, exchange.responderId].forEach((uidKey) => {
      U.notify(
        uidKey,
        'exchange',
        `交换单 ${exchange.id} 经平台核实已标记完成，欢迎留下感谢卡`,
        { page: 'exchange', id: exchange.id }
      );
    });
    audit(
      'exchange.complete',
      { exchangeId, resolution, items: itemResults },
      actor
    );
  }

  store.save();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 重置演示数据
// ---------------------------------------------------------------------------

function reseed(actor) {
  if (!reseedAllowed()) {
    throw new ApiError('FORBIDDEN', '当前环境已关闭演示数据重置', 403);
  }
  store.reset();
  // reset 后内存中的 db 已是全新种子（adminTokens 为空），旧 token 全部失效
  audit('reseed', { note: '演示数据已重置为种子状态' }, actor);
  return { ok: true };
}

module.exports = {
  login,
  overview,
  listVerifications,
  reviewVerification,
  listItems,
  reviewItem,
  listReports,
  resolveReport,
  listExchanges,
  resolveExchange,
  reseed,
};
