'use strict';

/**
 * OWNER: A1 — 身份、资料、学生认证、消息权限、拉黑
 * 契约：docs/03-接口契约.md §2.1、§3.2
 *
 * 导出：listDemoAccounts, login, logout, getMe, updateMe,
 *       getVerification, submitVerification, setBlock, deactivate, profile
 */

const crypto = require('node:crypto');
const store = require('../lib/store');
const U = require('../lib/util');

const DEMO_ACCOUNT_IDS = ['u1', 'u3', 'u5'];
const CAMPUSES = ['东校区', '西校区', '北校区'];
const MESSAGE_POLICIES = ['all', 'friends', 'none'];
const EDU_SUFFIX = '.edu.cn';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function db() {
  return store.get();
}

function len(str) {
  return Array.from(str).length;
}

function isBlank(v) {
  return v === undefined || v === null || String(v).trim() === '';
}

/** 演示账号列表（公开，仅暴露展示字段） */
function listDemoAccounts() {
  const accounts = DEMO_ACCOUNT_IDS.map((id) => U.userById(id))
    .filter(Boolean)
    .map((u) => ({
      id: u.id,
      nickname: u.nickname,
      avatar: u.avatar,
      avatarBg: u.avatarBg,
      college: u.college,
      grade: u.grade,
      campus: u.campus,
      verified: U.isVerified(u),
      verificationStatus: u.verification ? u.verification.status : 'none',
      bio: u.bio,
    }));
  return { accounts };
}

/** 登录：只接受已存在用户，签发随机 session token 写入 sessions */
function login(userId) {
  if (isBlank(userId)) throw new U.ApiError('VALIDATION', '请选择一个演示账号', 400);
  const user = U.userById(String(userId).trim());
  if (!user) throw new U.ApiError('NOT_FOUND', '账号不存在', 404);
  if (user.deactivatedAt) throw new U.ApiError('CONFLICT_STATE', '该账号已注销，无法登录', 409);

  const token = 's_' + crypto.randomBytes(16).toString('hex');
  db().sessions.unshift({ token, userId: user.id, createdAt: U.nowISO() });
  store.save();
  return { token, user: U.meView(user) };
}

/** 登出：删除当前 token 对应的 session */
function logout(rawToken) {
  if (!isBlank(rawToken)) {
    const d = db();
    const before = d.sessions.length;
    d.sessions = d.sessions.filter((s) => s.token !== rawToken);
    if (d.sessions.length !== before) store.save();
  }
  return { ok: true };
}

function getMe(user) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  return { me: U.meView(user) };
}

/** 修改资料：仅白名单字段 */
function updateMe(user, body) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  const input = body || {};
  const patch = {};

  if (input.nickname !== undefined) {
    const nickname = String(input.nickname).trim();
    if (len(nickname) < 2 || len(nickname) > 12) {
      throw new U.ApiError('VALIDATION', '昵称需要 2–12 个字', 400);
    }
    patch.nickname = nickname;
  }

  if (input.avatar !== undefined) {
    const avatar = String(input.avatar).trim();
    if (!avatar || len(avatar) > 8) throw new U.ApiError('VALIDATION', '头像格式不正确', 400);
    patch.avatar = avatar;
  }

  if (input.avatarBg !== undefined) {
    const bg = String(input.avatarBg).trim();
    if (!bg || bg.length > 160) throw new U.ApiError('VALIDATION', '头像背景格式不正确', 400);
    patch.avatarBg = bg;
  }

  if (input.bio !== undefined) {
    const bio = String(input.bio).trim();
    if (len(bio) > 80) throw new U.ApiError('VALIDATION', '简介最多 80 个字', 400);
    patch.bio = bio;
  }

  if (input.interests !== undefined) {
    if (!Array.isArray(input.interests)) throw new U.ApiError('VALIDATION', '兴趣需要是数组', 400);
    const interests = input.interests
      .map((i) => String(i).trim())
      .filter(Boolean)
      .filter((i, idx, arr) => arr.indexOf(i) === idx);
    if (interests.length > 6) throw new U.ApiError('VALIDATION', '兴趣最多 6 个', 400);
    if (interests.some((i) => len(i) > 12)) {
      throw new U.ApiError('VALIDATION', '单个兴趣最多 12 个字', 400);
    }
    patch.interests = interests;
  }

  if (input.messagePolicy !== undefined) {
    const policy = String(input.messagePolicy);
    if (!MESSAGE_POLICIES.includes(policy)) {
      throw new U.ApiError('VALIDATION', '消息权限只能是 all / friends / none', 400);
    }
    patch.messagePolicy = policy;
  }

  if (input.campus !== undefined) {
    const campus = String(input.campus).trim();
    if (!CAMPUSES.includes(campus)) {
      throw new U.ApiError('VALIDATION', '校区不在可选范围内', 400);
    }
    patch.campus = campus;
  }

  if (!Object.keys(patch).length) {
    throw new U.ApiError('VALIDATION', '没有可更新的字段', 400);
  }

  Object.assign(user, patch);
  store.save();
  return { me: U.meView(user) };
}

function getVerification(user) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  return {
    verification: user.verification || { status: 'none' },
    me: U.meView(user),
  };
}

/**
 * 提交学生认证（按验收口径定稿）：
 * - verified：已通过认证，再次提交 → 409 CONFLICT_STATE；
 * - pending：允许覆盖重提（更新 email/material/submittedAt，状态保持 pending），
 *   与验收清单 §5 及 E2E-1 第 5 步一致；
 * - none/rejected：正常提交进入 pending。
 */
function submitVerification(user, body) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  const input = body || {};
  const status = user.verification ? user.verification.status : 'none';

  if (status === 'verified') {
    throw new U.ApiError('CONFLICT_STATE', '你已经通过学生认证了', 409);
  }

  const email = String(input.email || '').trim();
  if (!EMAIL_RE.test(email) || !email.toLowerCase().endsWith(EDU_SUFFIX)) {
    throw new U.ApiError('VALIDATION', '请填写以 .edu.cn 结尾的校园邮箱', 400);
  }

  const material = String(input.material || '').trim();
  if (!material) throw new U.ApiError('VALIDATION', '请上传学生证明材料', 400);
  if (material.length > 160) throw new U.ApiError('VALIDATION', '材料名称过长', 400);

  const now = U.nowISO();
  user.verification = {
    status: 'pending',
    email,
    material,
    note: isBlank(input.note) ? null : String(input.note).trim().slice(0, 120),
    submittedAt: now,
    reviewedAt: null,
    validUntil: null,
    reason: null,
  };
  store.save();
  return { me: U.meView(user) };
}

/** 拉黑 / 解除拉黑（只改自己的 blocked 数组） */
function setBlock(user, body) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  const input = body || {};
  const targetId = String(input.targetId || '').trim();
  if (!targetId) throw new U.ApiError('VALIDATION', '缺少 targetId', 400);
  if (targetId === user.id) throw new U.ApiError('VALIDATION', '不能拉黑自己', 400);

  const target = U.userById(targetId);
  if (!target) throw new U.ApiError('NOT_FOUND', '用户不存在', 404);

  const blocked = input.blocked === undefined ? true : !!input.blocked;
  const list = Array.isArray(user.blocked) ? user.blocked : (user.blocked = []);
  const has = list.includes(targetId);
  if (blocked && !has) list.push(targetId);
  if (!blocked && has) list.splice(list.indexOf(targetId), 1);
  store.save();
  return { ok: true };
}

/** 注销：软删除，保留数据用于审计 */
function deactivate(user) {
  if (!user) throw new U.ApiError('UNAUTHENTICATED', '请先登录', 401);
  user.deactivatedAt = U.nowISO();
  user.verification = Object.assign({}, user.verification || { status: 'none' }, {
    status: 'none',
    reviewedAt: null,
    validUntil: null,
    reason: null,
  });
  store.save();
  return { ok: true };
}

/** 他人公开主页：不含真名/学号/邮箱 */
function profile(viewer, targetId) {
  const target = U.userById(String(targetId || '').trim());
  if (!target || target.deactivatedAt) throw new U.ApiError('NOT_FOUND', '用户不存在', 404);

  const viewerId = viewer ? viewer.id : null;
  const own = db().items.filter(
    (i) => i.ownerId === target.id && i.review === 'approved'
  );
  return {
    user: U.publicUser(target, viewerId),
    items: own.filter((i) => i.kind === 'item').map((i) => U.itemView(i, viewerId)),
    wishes: own.filter((i) => i.kind === 'wish').map((i) => U.itemView(i, viewerId)),
  };
}

module.exports = {
  listDemoAccounts,
  login,
  logout,
  getMe,
  updateMe,
  getVerification,
  submitVerification,
  setBlock,
  deactivate,
  profile,
};
