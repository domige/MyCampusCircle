// A6 · 交换纪念册
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { artStyle, avatar, esc, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-memories-css';
const CSS_HREF = '/css/pages/memories.css';

const MOOD_EMOJI = {
  开心: '😊',
  惊喜: '✨',
  治愈: '🌿',
  认识新朋友: '🤝',
  物尽其用: '♻️',
};

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function dateText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function memoryCard(m) {
  const mine = m.mine || {};
  const theirs = m.theirs || {};
  const other = m.other || {};
  const mood = m.mood || '物尽其用';
  const myCard = m.myFeedback && m.myFeedback.card;
  const theirCard = m.theirFeedback && m.theirFeedback.card;
  return `<article class="mem-item">
    <span class="mem-item__dot">${icon('check', 11)}</span>
    <p class="mem-item__date">${esc(dateText(m.completedAt))}</p>
    <div class="mem-card">
      <header class="mem-card__head">
        ${avatar(other, 36)}
        <div class="mem-card__who">
          <strong>${esc(other.nickname || '同学')}</strong>
          <small>${esc([other.college, other.grade].filter(Boolean).join(' · ') || '南山大学')}</small>
        </div>
        <span class="mem-card__mood">${esc(MOOD_EMOJI[mood] || '✨')} ${esc(mood)}</span>
      </header>

      <div class="mem-card__items">
        <div class="mem-card__side">
          <span class="mem-card__art" style="${artStyle(mine.art)}">${esc((mine.art || {}).emoji || '📦')}</span>
          <span class="mem-card__title">${esc(mine.title || '我的物品')}</span>
          <small>${esc(mine.condition || '')}</small>
        </div>
        <span class="mem-card__swap">${icon('swap', 16)}</span>
        <div class="mem-card__side">
          <span class="mem-card__art" style="${artStyle(theirs.art)}">${esc((theirs.art || {}).emoji || '📦')}</span>
          <span class="mem-card__title">${esc(theirs.title || '对方的物品')}</span>
          <small>${esc(theirs.condition || '')}</small>
        </div>
      </div>

      ${
        theirCard
          ? `<blockquote class="mem-quote mcc-serif">
              <span>TA 说</span>${esc(theirCard)}
            </blockquote>`
          : ''
      }
      ${
        myCard
          ? `<blockquote class="mem-quote mem-quote--mine mcc-serif">
              <span>我写</span>${esc(myCard)}
            </blockquote>`
          : ''
      }

      <footer class="mem-card__foot">
        <a class="mem-link" href="#/exchange/${esc(m.exchangeId)}">${icon('swap', 13)} 查看交换单</a>
        ${
          m.storyTitle
            ? `<a class="mem-story" href="#/" title="公开故事会出现在广场">${icon('star', 13)} 公开故事</a>`
            : '<span class="mem-story mem-story--private">仅双方可见</span>'
        }
      </footer>
    </div>
  </article>`;
}

export default {
  async render({ el }) {
    useCss();
    document.body.classList.remove('a6-detail');
    el.innerHTML = `<div class="mem-page">
      <header class="mem-head">
        <div>
          <p class="mem-kicker">纪念册</p>
          <h1>交换留下的东西</h1>
        </div>
        <span class="mem-head__count" id="mem-count">—</span>
      </header>
      <p class="mem-sub">物品离开了，故事留在这里。</p>
      <div id="mem-list" class="mem-list">
        <div class="mem-skeleton"><span class="mcc-skeleton"></span><span class="mcc-skeleton"></span></div>
      </div>
    </div>`;
    const page = el.querySelector('.mem-page');
    const listEl = page.querySelector('#mem-list');

    try {
      const data = await api.get('/api/v1/memories');
      const memories = data.memories || [];
      page.querySelector('#mem-count').textContent = `${memories.length} 次交换`;
      if (!memories.length) {
        listEl.innerHTML = `<div class="mem-empty">
          <span class="mem-empty__icon">${icon('star', 30)}</span>
          <h2>纪念册还是空的</h2>
          <p>完成第一次交换后，这里会留下双方物品、留言和当时的心情。</p>
          <a class="mcc-btn mcc-btn--primary" href="#/">去广场找一件闲置</a>
        </div>`;
        return;
      }
      listEl.innerHTML = `<div class="mem-timeline">${memories.map(memoryCard).join('')}</div>`;
    } catch (err) {
      page.querySelector('#mem-count').textContent = '—';
      listEl.innerHTML = `<div class="mem-empty">
        <span class="mem-empty__icon">${icon('bell', 28)}</span>
        <h2>纪念册没能打开</h2>
        <p>${esc(err.message || '请稍后再试')}</p>
        <button class="mcc-btn mcc-btn--ghost" id="mem-retry" type="button">重新加载</button>
      </div>`;
      const retry = page.querySelector('#mem-retry');
      if (retry) retry.addEventListener('click', () => location.reload());
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
