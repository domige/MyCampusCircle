// 我的页 / 我的发布（OWNER: A5）
// 渐变头部 + 三项统计 + 宫格入口 + 我的发布横滑 + 列表入口 + 退出登录。
// /me/items 作为本模块的子视图：全量「我的发布」列表（闲置/心愿筛选）。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  avatar,
  verifyBadge,
  itemWideCard,
  topBar,
  skeletonCards,
  emptyState,
  errorState,
  confirmDialog,
  handleApiError,
  toast,
  timeAgo,
} from '../core/ui.js';

let detach = null;

// §4.4 宫格：我的闲置 / 我的心愿 / 交换单 / 纪念册 / 好友 / 惊喜换
const GRID_TILES = [
  { href: '#/me/items?kind=item', iconName: 'bag', label: '我的闲置' },
  { href: '#/me/items?kind=wish', iconName: 'star', label: '我的心愿' },
  { href: '#/messages', iconName: 'swap', label: '交换单' },
  { href: '#/memories', iconName: 'book', label: '纪念册' },
  { href: '#/friends', iconName: 'users', label: '好友' },
  { href: '#/surprise', iconName: 'gift', label: '惊喜换' },
];

function verifyStatusText(status) {
  if (status === 'verified') return '已认证';
  if (status === 'pending') return '审核中';
  if (status === 'rejected') return '已驳回';
  return '未认证';
}

function statCell(num, label, id = '') {
  return `<div class="mcc-me__stat"${id ? ` id="${id}"` : ''}>
    <strong class="mcc-num">${num}</strong>
    <span>${label}</span>
  </div>`;
}

export default {
  async render({ el, path, query }) {
    if (typeof detach === 'function') detach();
    const isItemsView = path === '/me/items';

    /* ---------------- /me/items 子视图 ---------------- */
    if (isItemsView) {
      const initialKind = query && (query.kind === 'item' || query.kind === 'wish') ? query.kind : 'all';
      let filter = initialKind;
      let items = [];
      let loading = true;
      let error = '';

      const paintList = () => {
        const body = el.querySelector('#my-items-body');
        if (!body) return;
        if (loading) {
          body.innerHTML = `<div class="mcc-me__items-pad">${skeletonCards(4)}</div>`;
          return;
        }
        if (error) {
          body.innerHTML = `<div class="mcc-me__items-pad">${errorState(error)}</div>`;
          return;
        }
        const list = items.filter((it) => filter === 'all' || it.kind === filter);
        if (!list.length) {
          body.innerHTML = `<div class="mcc-me__items-pad">${emptyState({
            emoji: '📦',
            title: filter === 'all' ? '你还没有发布内容' : filter === 'item' ? '还没有闲置物品' : '还没有心愿',
            desc: '发布第一件闲置，让交换开始。',
            actionText: '去发布',
            actionHref: '#/publish?kind=item',
          })}</div>`;
          return;
        }
        body.innerHTML = `<div class="mcc-me__items-stack">${list.map((it) => itemWideCard(it)).join('')}</div>`;
      };

      const chipActive = (key) => (initialKind === key ? ' is-active' : '');
      el.innerHTML = `
        ${topBar({ title: '我的发布', fallback: '/me' })}
        <div class="mcc-chips mcc-me__filter" role="tablist" aria-label="类型筛选">
          <button type="button" class="mcc-chip${chipActive('all')}" data-mfilter="all">全部</button>
          <button type="button" class="mcc-chip${chipActive('item')}" data-mfilter="item">闲置</button>
          <button type="button" class="mcc-chip${chipActive('wish')}" data-mfilter="wish">心愿</button>
        </div>
        <div id="my-items-body">${`<div class="mcc-me__items-pad">${skeletonCards(4)}</div>`}</div>`;

      const onClick = (e) => {
        const btn = e.target.closest('[data-mfilter]');
        if (!btn) return;
        filter = btn.dataset.mfilter;
        el.querySelectorAll('[data-mfilter]').forEach((b) => b.classList.toggle('is-active', b === btn));
        const qs = filter === 'all' ? '' : `?kind=${encodeURIComponent(filter)}`;
        history.replaceState(null, '', `#/me/items${qs}`);
        paintList();
      };
      el.addEventListener('click', onClick);
      detach = () => el.removeEventListener('click', onClick);

      try {
        const data = await api.get('/api/v1/items');
        items = data.items || [];
        loading = false;
      } catch (err) {
        loading = false;
        error = err?.message || '加载失败';
      }
      paintList();
      return;
    }

    /* ---------------- /me 主页 ---------------- */
    const me = store.get('me') || {};
    const unread = store.get('unread') || 0;
    const verified = !!(me.verified || me.verificationStatus === 'verified');

    el.innerHTML = `
      <div class="mcc-me">
        <div class="mcc-me__hero" style="background:${me.avatarBg || 'linear-gradient(135deg,var(--mcc-brand),var(--mcc-brand-deep))'}">
          <div class="mcc-me__hero-top">
            <a class="mcc-icon-btn mcc-me__settings" href="#/settings" aria-label="设置">${icon('settings', 20)}</a>
          </div>
          <div class="mcc-me__id">
            ${avatar(me, 66)}
            <div class="mcc-me__id-text">
              <div class="mcc-me__name-row">
                <h1 class="mcc-me__name">${esc(me.nickname || '同校同学')}</h1>
                ${verifyBadge(me)}
              </div>
              <p class="mcc-me__meta">${esc(me.college || '')}${me.grade ? ` · ${esc(me.grade)}` : ''}${
      me.campus ? ` · ${esc(me.campus)}` : ''
    }</p>
              ${me.bio ? `<p class="mcc-me__bio mcc-clamp-2">${esc(me.bio)}</p>` : ''}
            </div>
          </div>
        </div>

        <div class="mcc-container">
          <div class="mcc-me__stats">
            ${statCell(me.exchangeCount ?? 0, '完成交换')}
            ${statCell(me.thanksCount ?? 0, '收到感谢')}
            ${statCell('–', '好友', 'me-stat-friends')}
          </div>

          ${
            !verified
              ? `<a class="mcc-notice-bar mcc-me__verify-banner" href="#/verify">
                  ${icon('shield', 17)}
                  <span class="mcc-notice-bar__text">${
                    me.verificationStatus === 'pending'
                      ? '认证审核中，完成后即可发布与交换'
                      : me.verificationStatus === 'rejected'
                        ? '学生认证未通过，可修改材料后重新提交'
                        : '完成学生认证，解锁发布、聊天与交换'
                  }</span>
                  <span class="mcc-notice-bar__btn">${
                    me.verificationStatus === 'pending' ? '查看进度' : me.verificationStatus === 'rejected' ? '重新认证' : '去认证'
                  }</span>
                </a>`
              : ''
          }

          <div class="mcc-me__grid mcc-me__grid--tiles">
            ${GRID_TILES.map(
              (t) => `
              <a class="mcc-me__tile" href="${t.href}">
                <span class="mcc-me__tile-ico">${icon(t.iconName, 22)}</span>
                <span class="mcc-me__tile-label">${esc(t.label)}</span>
              </a>`
            ).join('')}
          </div>

          <div class="mcc-me__rows">
            <a class="mcc-me__row" href="#/verify">
              <span class="mcc-me__row-ico">${icon('shield', 19)}</span>
              <span class="mcc-me__row-label">学生认证</span>
              <span class="mcc-me__row-value mcc-me__row-value--${esc(me.verificationStatus || 'none')}">${verifyStatusText(
                me.verificationStatus
              )}</span>
              <span class="mcc-me__row-arrow">${icon('arrow', 16)}</span>
            </a>
            <a class="mcc-me__row" href="#/notifications">
              <span class="mcc-me__row-ico">${icon('bell', 19)}</span>
              <span class="mcc-me__row-label">消息通知</span>
              ${unread > 0 ? `<i class="mcc-me__row-badge">${unread > 99 ? '99+' : unread}</i>` : ''}
              <span class="mcc-me__row-arrow">${icon('arrow', 16)}</span>
            </a>
            <a class="mcc-me__row" href="#/settings">
              <span class="mcc-me__row-ico">${icon('settings', 19)}</span>
              <span class="mcc-me__row-label">设置</span>
              <span class="mcc-me__row-arrow">${icon('arrow', 16)}</span>
            </a>
          </div>

          <div class="mcc-sec-head mcc-me__sec-head">
            <h2 class="mcc-sec-head__title"><span class="mcc-sec-head__ico">${icon('bag', 18)}</span>我的发布</h2>
            <a class="mcc-sec-head__action" href="#/me/items">全部${icon('arrow', 14)}</a>
          </div>
          <div id="my-items" class="mcc-hscroll mcc-me__items">
            ${Array.from({ length: 3 })
              .map(
                () => `<div class="mcc-me__item-skel"><div class="mcc-skeleton" style="height:96px;border-radius:12px"></div>
                <div class="mcc-skeleton mcc-skeleton--line" style="margin-top:8px"></div></div>`
              )
              .join('')}
          </div>

          <div class="mcc-me__footer">
            <button type="button" class="mcc-btn mcc-btn--ghost mcc-btn--block mcc-me__logout" id="me-logout">
              ${icon('logout', 17)}退出登录
            </button>
            <p class="mcc-me__join">加入 MyCampusCircle · ${esc(timeAgo(me.joinedAt))}</p>
          </div>
        </div>
      </div>`;

    // 好友数（三项统计第三项）
    api
      .get('/api/v1/friends')
      .then((data) => {
        const statEl = el.querySelector('#me-stat-friends strong');
        if (statEl && statEl.isConnected) statEl.textContent = String((data.friends || []).length);
      })
      .catch((err) => console.warn('[mcc] friends count load failed', err));

    const itemsEl = el.querySelector('#my-items');
    api
      .get('/api/v1/items')
      .then((data) => {
        const list = (data.items || []).slice(0, 6);
        if (!itemsEl.isConnected) return;
        if (!list.length) {
          itemsEl.outerHTML = `<div class="mcc-container"><div class="mcc-me__empty-mini">
            <span>还没有发布内容</span>
            <a class="mcc-btn mcc-btn--accent mcc-btn--sm" href="#/publish?kind=item">去发布</a>
          </div></div>`;
          return;
        }
        itemsEl.innerHTML = list.map((it) => itemWideCard(it)).join('');
      })
      .catch((err) => {
        if (!itemsEl.isConnected) return;
        itemsEl.outerHTML = `<div class="mcc-container"><div class="mcc-me__empty-mini">
          <span class="mcc-muted">发布内容加载失败</span>
        </div></div>`;
        console.warn('[mcc] my items load failed', err);
      });

    const onClick = (e) => {
      if (!e.target.closest('#me-logout')) return;
      confirmDialog({
        title: '退出登录',
        desc: '退出后需要重新选择演示账号进入。确定退出吗？',
        confirmText: '退出',
        danger: true,
        onConfirm: async () => {
          try {
            await api.post('/api/v1/auth/logout', {});
          } catch (err) {
            console.warn('[mcc] logout api failed', err);
          }
          api.setToken('');
          store.set({ me: null, meta: null, unread: 0, booted: false });
          toast('已退出登录');
          location.hash = '#/welcome';
        },
      });
    };
    el.addEventListener('click', onClick);
    detach = () => el.removeEventListener('click', onClick);
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
