// A6 · 会话列表页
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { avatar, artStyle, esc, timeAgo, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-messages-css';
const CSS_HREF = '/css/pages/messages.css';

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function mutedIcon() {
  return `<span class="msg-muted" title="已静音">${icon('bell', 13)}</span>`;
}

function rowHtml(c) {
  const u = c.user || {};
  const art = c.item && c.item.art ? c.item.art : null;
  return `
    <button class="msg-row" data-id="${esc(c.id)}" type="button">
      <span class="msg-avatar">${avatar(u, 48)}</span>
      <span class="msg-main">
        <span class="msg-line">
          <strong class="msg-name">${esc(u.nickname || '同学')}</strong>
          ${u.verified ? `<span class="msg-verified">${icon('shield', 12)} 已认证</span>` : ''}
          ${c.muted ? mutedIcon() : ''}
          <span class="msg-time">${timeAgo(c.lastAt)}</span>
        </span>
        <span class="msg-preview">${esc(c.preview || '还没有消息')}</span>
      </span>
      ${art ? `<span class="msg-art" style="${artStyle(art)}"><span>${esc(art.emoji || '📦')}</span></span>` : ''}
      ${c.unread ? `<span class="msg-unread">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}
    </button>`;
}

export default {
  async render({ el }) {
    useCss();
    document.body.classList.remove('a6-detail');
    el.classList.remove('mcc-view--plain');
    el.innerHTML = `
      <div class="msg-page">
        <header class="msg-head">
          <div class="msg-head__top">
            <div>
              <p class="msg-kicker">消息</p>
              <h1>在聊的事</h1>
            </div>
            <span class="msg-head__badge" id="msg-total">—</span>
          </div>
          <label class="msg-search">
            ${icon('search', 17)}
            <input id="msg-q" type="search" placeholder="搜索昵称或物品" autocomplete="off" />
          </label>
        </header>
        <div id="msg-list" class="msg-list" aria-live="polite">
          ${Array.from({ length: 4 })
            .map(
              () => `<div class="msg-skeleton"><span class="mcc-skeleton msg-skeleton__a"></span>
              <span class="msg-skeleton__b"><i class="mcc-skeleton"></i><i class="mcc-skeleton short"></i></span></div>`
            )
            .join('')}
        </div>
      </div>`;

    const listEl = el.querySelector('#msg-list');
    let conversations = [];
    let keyword = '';

    function renderList() {
      const items = conversations.filter((c) => {
        if (!keyword) return true;
        const hay = `${(c.user && c.user.nickname) || ''} ${(c.item && c.item.title) || ''} ${c.preview || ''}`;
        return hay.toLowerCase().includes(keyword.toLowerCase());
      });
      if (!items.length) {
        listEl.innerHTML = `
          <div class="msg-empty">
            <span class="msg-empty__icon">${icon('chat', 30)}</span>
            <h2>${conversations.length ? '没有找到相关对话' : '还没有聊过天'}</h2>
            <p>${conversations.length ? '换个关键词试试' : '去广场看看，从一件闲置开始认识同校的人。'}</p>
            ${conversations.length ? '' : '<a class="mcc-btn mcc-btn--primary" href="#/">去逛逛</a>'}
          </div>`;
        return;
      }
      listEl.innerHTML = items.map(rowHtml).join('');
    }

    listEl.addEventListener('click', (event) => {
      const row = event.target.closest('.msg-row');
      if (!row) return;
      location.hash = `#/chat/${row.dataset.id}`;
    });

    const search = el.querySelector('#msg-q');
    search.addEventListener('input', () => {
      keyword = search.value.trim();
      renderList();
    });

    try {
      const data = await api.get('/api/v1/conversations');
      conversations = data.conversations || [];
      const unread = conversations.reduce((sum, c) => sum + (c.unread || 0), 0);
      el.querySelector('#msg-total').textContent = unread ? `${unread} 条未读` : `${conversations.length} 段对话`;
      renderList();
    } catch (err) {
      listEl.innerHTML = `
        <div class="msg-empty">
          <span class="msg-empty__icon">${icon('bell', 28)}</span>
          <h2>消息没能加载</h2>
          <p>${esc(err.message || '请稍后再试')}</p>
          <button class="mcc-btn mcc-btn--ghost" id="msg-retry" type="button">重新加载</button>
        </div>`;
      const retry = listEl.querySelector('#msg-retry');
      if (retry) retry.addEventListener('click', () => location.reload());
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
