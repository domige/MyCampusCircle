// A6 · 主题惊喜换
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { artStyle, esc, sheet, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-surprise-css';
const CSS_HREF = '/css/pages/surprise.css';

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function themeCard(t) {
  const mine = t.mine || [];
  return `<article class="sp-card" data-theme="${esc(t.id)}" style="--sp-color:${esc(t.color || '#E6F1EB')}">
    <div class="sp-card__top">
      <span class="sp-card__emoji">${esc(t.emoji || '🎁')}</span>
      <div class="sp-card__title">
        <h2>${esc(t.name)}</h2>
        <p>${esc(t.desc || '')}</p>
      </div>
      ${t.joinedByMe ? `<span class="sp-joined">${icon('check', 11)} 已参与</span>` : ''}
    </div>
    <p class="sp-rule"><span>规则</span>${esc(t.rule || '')}</p>
    <div class="sp-meta">
      <span>${icon('user', 13)} ${Number(t.joins || 0)} 人参与</span>
      <span>${icon('clock', 13)} 截止 ${esc(t.deadline || '—')}</span>
    </div>
    ${
      mine.length
        ? `<div class="sp-mine">
            <span class="sp-mine__label">我的惊喜物品</span>
            <div class="sp-mine__list">
              ${mine
                .map(
                  (i) => `<a class="sp-mine__item" href="#/item/${esc(i.id)}">
                    <span style="${artStyle(i.art)}">${esc((i.art || {}).emoji || '🎁')}</span>
                    <small>${esc(i.title || '')}</small>
                  </a>`
                )
                .join('')}
            </div>
          </div>`
        : ''
    }
    <button class="sp-join ${t.joinedByMe ? 'sp-join--more' : ''}" type="button" data-join="${esc(t.id)}">
      ${t.joinedByMe ? '再加一件' : '参加这个主题'}
      ${icon('arrow', 16)}
    </button>
  </article>`;
}

export default {
  async render({ el }) {
    useCss();
    document.body.classList.remove('a6-detail');
    el.innerHTML = `<div class="sp-page">
      <header class="sp-head">
        <p class="sp-kicker">惊喜换</p>
        <h1>不知道会换到什么，<br />但会认识一个人</h1>
        <p class="sp-head__sub">围绕一个主题，把你的闲置交给同校的陌生人，也收到一份未知的心意。</p>
      </header>

      <div class="sp-promise">
        <span>${icon('shield', 14)} 全程免费</span>
        <span>${icon('gift', 14)} 交付前保密</span>
        <span>${icon('check', 14)} 可验货取消</span>
      </div>

      <div id="sp-list" class="sp-list">
        ${Array.from({ length: 3 })
          .map(() => '<div class="sp-skeleton mcc-skeleton"></div>')
          .join('')}
      </div>
      <p class="sp-note">${icon('leaf', 13)} 惊喜换不额外收费；线下交付时请先验货，不合适可以当场取消。</p>
    </div>`;

    const page = el.querySelector('.sp-page');
    const listEl = page.querySelector('#sp-list');
    let themes = [];
    let me = null;

    function verifyGuide() {
      sheet({
        title: '先完成学生认证',
        body: `<p class="mcc-muted" style="font-size:14px;line-height:1.8;margin-bottom:12px">
          惊喜换需要同校身份，认证后才能参加主题、发布惊喜物品。真名和学号不会公开展示。</p>
          <div class="sp-sheet-tip">${icon('shield', 15)} 认证后，交换双方都更安心。</div>`,
        actions: [
          { text: '稍后再说', variant: 'ghost' },
          {
            text: '去认证',
            variant: 'primary',
            onClick: () => {
              location.hash = '#/verify';
            },
          },
        ],
      });
    }

    function goPublish(themeId) {
      if (!me || !me.verified) {
        verifyGuide();
        return;
      }
      location.hash = `#/publish?theme=${encodeURIComponent(themeId)}&surprise=1`;
    }

    listEl.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-join]');
      if (!btn) return;
      goPublish(btn.dataset.join);
    });

    try {
      const [themeData, meData] = await Promise.all([
        api.get('/api/v1/themes'),
        api.get('/api/v1/me').catch(() => null),
      ]);
      themes = themeData.themes || [];
      me = meData ? meData.me : null;
      if (!themes.length) {
        listEl.innerHTML = `<div class="sp-empty">
          <span class="sp-empty__icon">${icon('gift', 30)}</span>
          <h2>暂时没有进行中的主题</h2>
          <p>下一期主题正在准备中，先去广场看看别的闲置吧。</p>
          <a class="mcc-btn mcc-btn--primary" href="#/">去广场</a>
        </div>`;
        return;
      }
      listEl.innerHTML = themes.map(themeCard).join('');
    } catch (err) {
      listEl.innerHTML = `<div class="sp-empty">
        <span class="sp-empty__icon">${icon('bell', 28)}</span>
        <h2>主题没能加载</h2>
        <p>${esc(err.message || '请稍后再试')}</p>
        <button class="mcc-btn mcc-btn--ghost" id="sp-retry" type="button">重新加载</button>
      </div>`;
      const retry = page.querySelector('#sp-retry');
      if (retry) retry.addEventListener('click', () => location.reload());
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
