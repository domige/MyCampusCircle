// A6 · 好友列表
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { avatar, esc, sheet, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-friends-css';
const CSS_HREF = '/css/pages/friends.css';

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function friendRow(u) {
  const meta = [u.college, u.grade, u.campus].filter(Boolean).join(' · ');
  return `<article class="fr-row" data-id="${esc(u.id)}">
    <a class="fr-row__main" href="#/u/${esc(u.id)}">
      ${avatar(u, 48)}
      <span class="fr-row__info">
        <span class="fr-row__name">
          ${esc(u.nickname || '同学')}
          ${u.verified ? `<i class="fr-verified" title="学生已认证">${icon('shield', 11)}</i>` : ''}
        </span>
        <span class="fr-row__meta mcc-ellipsis">${esc(meta || '南山大学')}</span>
        <span class="fr-row__stats">
          <span>${icon('swap', 12)} 交换 ${Number(u.exchangeCount || 0)} 次</span>
          <span>${icon('heart', 12)} 感谢 ${Number(u.thanksCount || 0)}</span>
        </span>
      </span>
    </a>
    <button class="fr-msg" type="button" data-msg="${esc(u.id)}" aria-label="给 ${esc(u.nickname || '')} 发消息">
      ${icon('chat', 18)}
    </button>
  </article>`;
}

export default {
  async render({ el }) {
    useCss();
    document.body.classList.remove('a6-detail');
    el.innerHTML = `<div class="fr-page">
      <header class="fr-head">
        <div>
          <p class="fr-kicker">好友</p>
          <h1>交换过的人</h1>
        </div>
        <span class="fr-head__count" id="fr-count">—</span>
      </header>
      <p class="fr-sub">每一次交换，都是一次认识同校人的机会。</p>
      <div id="fr-list" class="fr-list">${Array.from({ length: 3 })
        .map(
          () => `<div class="fr-skeleton"><span class="mcc-skeleton fr-skeleton__avatar"></span>
          <span class="fr-skeleton__lines"><i class="mcc-skeleton"></i><i class="mcc-skeleton short"></i></span></div>`
        )
        .join('')}</div>
    </div>`;
    const page = el.querySelector('.fr-page');
    const listEl = page.querySelector('#fr-list');
    let friends = [];

    async function openChat(u) {
      if (u.conversationId) {
        location.hash = `#/chat/${u.conversationId}`;
        return;
      }
      sheet({
        title: `和 ${u.nickname || '同学'} 打个招呼`,
        body: `<p class="mcc-muted" style="font-size:14px;line-height:1.8;margin-bottom:10px">
          你们还没有聊过天。去 TA 的物品页看看，从一件闲置开始，是最自然的开场。</p>
        <div class="fr-sheet-user">${avatar(u, 44)}<div><strong>${esc(u.nickname || '')}</strong>
        <small>${esc([u.college, u.grade].filter(Boolean).join(' · ') || '南山大学')}</small></div></div>`,
        actions: [
          { text: '再想想', variant: 'ghost' },
          {
            text: '看看 TA 的物品',
            variant: 'primary',
            onClick: () => {
              location.hash = `#/u/${u.id}`;
            },
          },
        ],
      });
    }

    function paint() {
      if (!friends.length) {
        listEl.innerHTML = `<div class="fr-empty">
          <span class="fr-empty__icon">${icon('user', 30)}</span>
          <h2>还没有好友</h2>
          <p>完成一次交换，或从对方主页加好友，都会出现在这里。</p>
          <a class="mcc-btn mcc-btn--primary" href="#/">去广场看看</a>
        </div>`;
        page.querySelector('#fr-count').textContent = '0 位';
        return;
      }
      page.querySelector('#fr-count').textContent = `${friends.length} 位`;
      listEl.innerHTML = friends.map(friendRow).join('');
    }

    listEl.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-msg]');
      if (!btn) return;
      const u = friends.find((f) => f.id === btn.dataset.msg);
      if (u) openChat(u);
    });

    try {
      const data = await api.get('/api/v1/friends');
      friends = data.friends || [];
      paint();
    } catch (err) {
      page.querySelector('#fr-count').textContent = '—';
      listEl.innerHTML = `<div class="fr-empty">
        <span class="fr-empty__icon">${icon('bell', 28)}</span>
        <h2>好友没能加载</h2>
        <p>${esc(err.message || '请稍后再试')}</p>
        <button class="mcc-btn mcc-btn--ghost" id="fr-retry" type="button">重新加载</button>
      </div>`;
      const retry = page.querySelector('#fr-retry');
      if (retry) retry.addEventListener('click', () => location.reload());
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
