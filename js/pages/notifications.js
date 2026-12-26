// 消息通知页（OWNER: A5）
// GET /notifications 列表 + 全部已读（POST /notifications/read）+ 按 link 跳转。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  topBar,
  timeAgo,
  errorState,
  emptyState,
  handleApiError,
  toast,
} from '../core/ui.js';

let detach = null;

const TYPE_META = {
  like: { iconName: 'heart', cls: 'like', label: '点赞' },
  wishMatch: { iconName: 'star', cls: 'match', label: '心愿匹配' },
  exchange: { iconName: 'swap', cls: 'exchange', label: '交换' },
  comment: { iconName: 'chat', cls: 'comment', label: '留言' },
  thanks: { iconName: 'gift', cls: 'thanks', label: '感谢' },
};

function linkHref(link) {
  if (!link) return '#/';
  const id = encodeURIComponent(link.id || '');
  switch (link.page) {
    case 'item':
      return `#/item/${id}`;
    case 'exchange':
      return `#/exchange/${id}`;
    case 'thanks':
      return `#/thanks/${id}`;
    default:
      return '#/';
  }
}

function noticeHTML(n) {
  const meta = TYPE_META[n.type] || { iconName: 'bell', cls: '', label: '通知' };
  return `<a class="mcc-notice ${n.read ? '' : 'is-unread'}" href="${linkHref(n.link)}">
    <span class="mcc-notice__ico mcc-notice__ico--${meta.cls}">${icon(meta.iconName, 20)}</span>
    <span class="mcc-notice__main">
      <span class="mcc-notice__text">${esc(n.text)}</span>
      <span class="mcc-notice__time">${meta.label} · ${timeAgo(n.createdAt)}</span>
    </span>
    ${n.read ? '' : '<i class="mcc-notice__dot" aria-label="未读"></i>'}
  </a>`;
}

function skeletonList(n = 5) {
  return `<div class="mcc-list-rows mcc-notifications__list">${Array.from({ length: n })
    .map(
      () => `<div class="mcc-notice">
        <span class="mcc-skeleton" style="width:42px;height:42px;border-radius:50%;flex:none"></span>
        <span class="mcc-grow">
          <span class="mcc-skeleton mcc-skeleton--line"></span>
          <span class="mcc-skeleton mcc-skeleton--line short" style="margin-top:8px"></span>
        </span>
      </div>`
    )
    .join('')}</div>`;
}

export default {
  async render({ el }) {
    if (typeof detach === 'function') detach();

    let list = [];
    let unread = 0;
    let loading = true;
    let error = '';

    const paint = () => {
      el.innerHTML = `
        <div class="mcc-notifications">
          ${topBar({
            title: '消息通知',
            fallback: '/',
            right:
              unread > 0 && !loading
                ? `<button type="button" class="mcc-notifications__read-all" id="read-all">全部已读</button>`
                : '',
          })}
          <div class="mcc-container mcc-notifications__body" id="notice-body">
            ${
              loading
                ? skeletonList()
                : error
                ? errorState(error)
                : list.length
                ? `<div class="mcc-list-rows mcc-notifications__list">${list.map(noticeHTML).join('')}</div>`
                : emptyState({
                    emoji: '🔔',
                    title: '暂时没有新通知',
                    desc: '有人点赞、留言或想和你交换时，会出现在这里。',
                    actionText: '回广场逛逛',
                    actionHref: '#/',
                  })
            }
          </div>
        </div>`;
    };

    const load = async () => {
      loading = true;
      error = '';
      paint();
      try {
        const data = await api.get('/api/v1/notifications');
        list = data.list || [];
        unread = data.unread ?? list.filter((n) => !n.read).length;
        loading = false;
      } catch (err) {
        loading = false;
        error = err?.message || '通知加载失败';
      }
      paint();
    };

    const onClick = async (e) => {
      const btn = e.target.closest('#read-all');
      if (!btn) return;
      btn.disabled = true;
      btn.textContent = '已读中…';
      try {
        await api.post('/api/v1/notifications/read', {});
        list = list.map((n) => ({ ...n, read: true }));
        unread = 0;
        store.set({ unread: 0 });
        toast('已全部标记为已读');
        paint();
      } catch (err) {
        handleApiError(err);
        btn.disabled = false;
        btn.textContent = '全部已读';
      }
    };

    el.addEventListener('click', onClick);
    detach = () => el.removeEventListener('click', onClick);

    load();
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
