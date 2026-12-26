// MyCampusCircle · 基础组件工具（基线版本，A5 接手后扩展）
// 供 A5/A6 页面共用：转义、时间、头像、物品图样式、Toast、底部弹层、确认框。
// 合并后由 A5 扩展，但请保持以下函数签名不变，避免 A6 页面失效。

import { icon } from './icons.js';
import { store } from './store.js';

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function artStyle(art) {
  const a = art || {};
  const from = a.from || '#E9D9C6';
  const to = a.to || '#D3B393';
  return `background:linear-gradient(140deg,${from},${to})`;
}

export function avatar(user, size = 40) {
  const u = user || {};
  return `<span class="mcc-avatar" style="width:${size}px;height:${size}px;background:${
    u.avatarBg || 'linear-gradient(135deg,#E6F1EB,#CFE3D8)'
  }" title="${esc(u.nickname || '')}">
    <span style="font-size:${Math.round(size * 0.46)}px">${esc(u.avatar || '🙂')}</span>
    ${u.verified ? `<i class="mcc-avatar__badge" title="学生已认证">${icon('shield', 10)}</i>` : ''}
  </span>`;
}

export function toast(message, type = 'info') {
  const layer = document.getElementById('mcc-layer') || document.body;
  const el = document.createElement('div');
  el.className = `mcc-toast mcc-toast--${type}`;
  el.textContent = message;
  layer.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  setTimeout(() => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 220);
  }, 2200);
}

let activeSheet = null;

export function sheet({ title, body, actions, onMount }) {
  closeSheet();
  const layer = document.getElementById('mcc-layer') || document.body;
  const wrap = document.createElement('div');
  wrap.className = 'mcc-sheet-wrap';
  wrap.innerHTML = `
    <div class="mcc-sheet-mask" data-close="1"></div>
    <div class="mcc-sheet" role="dialog" aria-modal="true" aria-label="${esc(title || '')}">
      <span class="mcc-sheet__handle"></span>
      <div class="mcc-sheet__head">
        <strong>${esc(title || '')}</strong>
        <button class="mcc-icon-btn" data-close="1" aria-label="关闭">${icon('close', 18)}</button>
      </div>
      <div class="mcc-sheet__body"></div>
      ${actions ? '<div class="mcc-sheet__foot"></div>' : ''}
    </div>`;
  const bodyEl = wrap.querySelector('.mcc-sheet__body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof Node) bodyEl.appendChild(body);
  if (actions) {
    const foot = wrap.querySelector('.mcc-sheet__foot');
    actions.forEach((a) => {
      const btn = document.createElement('button');
      btn.className = `mcc-btn mcc-btn--${a.variant || 'ghost'}`;
      btn.textContent = a.text;
      btn.addEventListener('click', async () => {
        if (a.onClick) await a.onClick();
        if (a.keepOpen !== true) closeSheet();
      });
      foot.appendChild(btn);
    });
  }
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeSheet();
  });
  layer.appendChild(wrap);
  activeSheet = wrap;
  requestAnimationFrame(() => wrap.classList.add('is-in'));
  if (onMount) onMount(wrap);
  return wrap;
}

export function closeSheet() {
  if (!activeSheet) return;
  const el = activeSheet;
  activeSheet = null;
  el.classList.remove('is-in');
  setTimeout(() => el.remove(), 220);
}

export function confirmDialog({ title, desc, confirmText = '确认', danger = false, onConfirm }) {
  return sheet({
    title,
    body: `<p class="mcc-muted" style="margin-bottom:8px">${esc(desc || '')}</p>`,
    actions: [
      { text: '再想想', variant: 'ghost' },
      {
        text: confirmText,
        variant: danger ? 'danger' : 'primary',
        onClick: onConfirm,
      },
    ],
  });
}

export function skeletonCards(n = 4) {
  return `<div class="mcc-skeleton-grid">${Array.from({ length: n })
    .map(
      () => `<div class="mcc-skeleton-card">
        <div class="mcc-skeleton mcc-skeleton--art"></div>
        <div class="mcc-skeleton mcc-skeleton--line"></div>
        <div class="mcc-skeleton mcc-skeleton--line short"></div>
      </div>`
    )
    .join('')}</div>`;
}

/* ============================================================
   A5 扩展：业务组件（页面共用，A6 也可直接使用）
   ============================================================ */

export const CATEGORY_VAR = {
  电子产品: '--mcc-cat-electronics',
  书籍教材: '--mcc-cat-books',
  衣物鞋包: '--mcc-cat-clothes',
  生活用品: '--mcc-cat-life',
  运动户外: '--mcc-cat-sports',
  兴趣好物: '--mcc-cat-hobby',
};

export function categoryStyle(name) {
  const v = CATEGORY_VAR[name];
  return v ? `style="--cat:var(${v})"` : '';
}

export function artTile(art, extraClass = '') {
  const a = art || {};
  const bg = `background:linear-gradient(140deg,${a.from || '#E9D9C6'},${a.to || '#D3B393'})`;
  return `<div class="mcc-art ${extraClass}" style="${bg}">
    <span class="mcc-art__noise" aria-hidden="true"></span>
    <span class="mcc-art__emoji">${esc(a.emoji || '🎁')}</span>
  </div>`;
}

/* 认证小徽标：已认证显示松绿盾，审核中显示金色钟 */
export function verifyBadge(user) {
  const u = user || {};
  if (u.verified || u.verificationStatus === 'verified') {
    return `<span class="mcc-vbadge mcc-vbadge--ok" title="已完成学生认证">${icon('shield', 12)}已认证</span>`;
  }
  if (u.verificationStatus === 'pending') {
    return `<span class="mcc-vbadge mcc-vbadge--pending" title="认证审核中">${icon('clock', 12)}审核中</span>`;
  }
  return '';
}

function cardStatusBadges(it) {
  const out = [];
  if (it.kind === 'wish') {
    out.push(`<span class="mcc-badge mcc-badge--wish">${icon('star', 11, { fill: true })}心愿</span>`);
  }
  if (it.review === 'pending') {
    out.push(`<span class="mcc-badge mcc-badge--review">${icon('clock', 11)}审核中</span>`);
  } else if (it.status === 'reserved') {
    out.push(`<span class="mcc-badge mcc-badge--reserved">交换中</span>`);
  } else if (it.status === 'exchanged' || it.status === 'closed') {
    out.push(`<span class="mcc-badge mcc-badge--done">已换出</span>`);
  }
  if (it.surprise) {
    out.push(`<span class="mcc-badge mcc-badge--gold">${icon('gift', 11)}惊喜换</span>`);
  }
  return out.length ? `<div class="mcc-card__badges">${out.join('')}</div>` : '';
}

/* 广场双列卡片（物品 / 心愿共用） */
export function itemCard(it) {
  return `<a class="mcc-card mcc-card--grid" href="#/item/${encodeURIComponent(it.id)}" data-id="${esc(it.id)}">
    <div class="mcc-card__media">
      ${artTile(it.art, 'mcc-art--card')}
      ${cardStatusBadges(it)}
    </div>
    <div class="mcc-card__body">
      <h3 class="mcc-card__title mcc-clamp-2">${esc(it.title)}</h3>
      <div class="mcc-card__meta">
        <span class="mcc-cat-tag" ${categoryStyle(it.category)}>${esc(it.category || '校园')}</span>
        <span class="mcc-card__like ${it.liked ? 'is-liked' : ''}">${icon('heart', 13, { fill: !!it.liked })}<span class="mcc-num">${it.likes || 0}</span></span>
      </div>
    </div>
  </a>`;
}

/* 横向宽卡（我的发布 / 相关推荐） */
export function itemWideCard(it) {
  return `<a class="mcc-card mcc-card--wide" href="#/item/${encodeURIComponent(it.id)}">
    <div class="mcc-card__media mcc-card__media--wide">
      ${artTile(it.art, 'mcc-art--wide')}
      ${cardStatusBadges(it)}
    </div>
    <div class="mcc-card__body mcc-card__body--wide">
      <h3 class="mcc-card__title mcc-clamp-2">${esc(it.title)}</h3>
      <p class="mcc-card__desc mcc-clamp-2">${esc(it.want || it.story || '')}</p>
      <div class="mcc-card__meta">
        <span class="mcc-cat-tag" ${categoryStyle(it.category)}>${esc(it.category || '')}</span>
        <span class="mcc-faint mcc-card__cond">${esc(it.condition || '')} · ${esc(it.campus || '')}</span>
      </div>
    </div>
  </a>`;
}

/* 广场故事通栏卡 */
export function storyCard(s) {
  const storyUser = s.user || s.owner;
  const foot = storyUser
    ? `<span class="mcc-story__user">${avatar(storyUser, 22)}<span class="mcc-ellipsis">${esc(storyUser.nickname || '同学')}</span></span>`
    : '';
  const inner = `
    <div class="mcc-story__art">
      ${artTile(s.art, 'mcc-art--story')}
      <span class="mcc-story__mood">${icon('leaf', 13)}${esc(s.mood || '校园故事')}</span>
    </div>
    <div class="mcc-story__body">
      <h3 class="mcc-story__title mcc-clamp-2">${esc(s.title)}</h3>
      <p class="mcc-story__content mcc-clamp-2">${esc(s.content || '')}</p>
      <div class="mcc-story__foot">
        ${foot}
        <span class="mcc-story__like ${s.liked ? 'is-liked' : ''}">${icon('heart', 14, { fill: !!s.liked })}<span class="mcc-num">${s.likes || 0}</span></span>
      </div>
    </div>`;
  return s.exchangeId
    ? `<a class="mcc-story" href="#/exchange/${encodeURIComponent(s.exchangeId)}">${inner}<span class="mcc-story__go">${icon('arrow', 16)}</span></a>`
    : `<article class="mcc-story">${inner}</article>`;
}

/* Feed entry 分发：{type:'item'|'wish'|'story', data} */
export function entryCard(entry) {
  if (!entry || !entry.data) return '';
  if (entry.type === 'story') return storyCard(entry.data);
  return itemCard(entry.data);
}

/* 筛选 chip */
export function chipHTML(label, { active = false, value = '', iconName = '', cls = '' } = {}) {
  return `<button type="button" class="mcc-chip ${active ? 'is-active' : ''} ${cls}" data-value="${esc(value)}">
    ${iconName ? icon(iconName, 14) : ''}<span>${esc(label)}</span>
  </button>`;
}

/* 区块标题 */
export function sectionHead(title, { actionText = '', actionHref = '', iconName = '' } = {}) {
  return `<div class="mcc-sec-head">
    <h2 class="mcc-sec-head__title">${iconName ? `<span class="mcc-sec-head__ico">${icon(iconName, 18)}</span>` : ''}${esc(title)}</h2>
    ${actionText ? `<a class="mcc-sec-head__action" href="${actionHref}">${esc(actionText)}${icon('arrow', 14)}</a>` : ''}
  </div>`;
}

/* 空态 / 错误态 */
export function emptyState({ emoji = '🫧', title = '这里还空空的', desc = '', actionText = '', actionHref = '#/' } = {}) {
  return `<div class="mcc-state mcc-state--empty">
    <div class="mcc-state__emoji">${esc(emoji)}</div>
    <p class="mcc-state__title">${esc(title)}</p>
    ${desc ? `<p class="mcc-state__desc">${esc(desc)}</p>` : ''}
    ${actionText ? `<a class="mcc-btn mcc-btn--primary mcc-state__btn" href="${actionHref}">${esc(actionText)}</a>` : ''}
  </div>`;
}

export function errorState(message = '加载失败，请稍后再试') {
  return `<div class="mcc-state mcc-state--error">
    <div class="mcc-state__emoji">😮‍💨</div>
    <p class="mcc-state__title">${esc(message)}</p>
    <button type="button" class="mcc-btn mcc-btn--ghost mcc-state__btn" data-retry="1">${icon('refresh', 16)}重新加载</button>
  </div>`;
}

/* 顶部导航栏（二级页统一使用） */
export function topBar({ title = '', subtitle = '', back = true, fallback = '/', right = '', transparent = false } = {}) {
  return `<header class="mcc-topbar ${transparent ? 'mcc-topbar--float' : ''}">
    <div class="mcc-topbar__inner">
      <div class="mcc-topbar__side">
        ${back ? `<button type="button" class="mcc-icon-btn mcc-topbar__back" data-back="1" data-fallback="${esc(fallback)}" aria-label="返回">${icon('back', 22)}</button>` : ''}
      </div>
      <div class="mcc-topbar__titles">
        <h1 class="mcc-topbar__title">${esc(title)}</h1>
        ${subtitle ? `<span class="mcc-topbar__sub">${esc(subtitle)}</span>` : ''}
      </div>
      <div class="mcc-topbar__side mcc-topbar__side--right">${right}</div>
    </div>
  </header>`;
}

/* 认证判断与全局拦截：未认证时弹出引导 Sheet，返回 false */
export function isVerified(me) {
  const u = me || store.get('me');
  return !!(u && (u.verified || u.verificationStatus === 'verified'));
}

export function verifyGuard() {
  if (isVerified()) return true;
  sheet({
    title: '先完成学生认证',
    body: `<div class="mcc-guard">
      <div class="mcc-guard__ico">${icon('shield', 30)}</div>
      <p class="mcc-guard__desc">认证后才能发布闲置、发起聊天和交换。校园邮箱 + 学生证即可，通常 1 个工作日内完成。</p>
      <ul class="mcc-guard__list">
        <li>${icon('checkCircle', 16)}同校身份，交换更放心</li>
        <li>${icon('checkCircle', 16)}发布、聊天、交换全部解锁</li>
        <li>${icon('checkCircle', 16)}认证信息仅用于身份核验</li>
      </ul>
    </div>`,
    actions: [
      { text: '再逛逛', variant: 'ghost' },
      {
        text: '去认证',
        variant: 'primary',
        onClick: () => {
          location.hash = '#/verify';
        },
      },
    ],
  });
  return false;
}

/* 页面统一错误处理：NEED_VERIFY 弹认证引导，401 回登录，其余 Toast */
export function handleApiError(err, { silent = false } = {}) {
  if (err && err.code === 'NEED_VERIFY') {
    verifyGuard();
    return;
  }
  if (err && err.code === 'UNAUTHENTICATED') {
    toast('登录已失效，请重新登录', 'error');
    setTimeout(() => {
      location.hash = '#/welcome';
    }, 600);
    return;
  }
  if (!silent) toast((err && err.message) || '操作失败，请稍后再试', 'error');
}

/* 表单字段外壳 */
export function fieldHTML({ label = '', required = false, hint = '', error = '', control = '' } = {}) {
  return `<label class="mcc-field">
    ${label ? `<span class="mcc-field__label">${esc(label)}${required ? '<i class="mcc-field__req">*</i>' : ''}</span>` : ''}
    ${control}
    ${error ? `<span class="mcc-field__error">${esc(error)}</span>` : hint ? `<span class="mcc-field__hint">${esc(hint)}</span>` : ''}
  </label>`;
}
