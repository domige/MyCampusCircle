// A6 · 交换完成与感谢卡
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { artStyle, avatar, esc, fmtDateTime, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-thanks-css';
const CSS_HREF = '/css/pages/thanks.css';
const MOODS = ['开心', '惊喜', '治愈', '认识新朋友', '物尽其用'];
const RATINGS = ['描述真实', '准时', '友好'];
const MAX_CARD = 140;

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function normalize(raw) {
  return raw && raw.exchange ? raw.exchange : raw;
}

function moodChips(moods, extraClass = '') {
  return `<div class="thx-stickers ${extraClass}">${(moods || [])
    .map((m) => `<span class="thx-sticker">${esc(m)}</span>`)
    .join('')}</div>`;
}

function feedbackBlock(title, fb, user) {
  if (!fb) {
    return `<div class="thx-fb thx-fb--empty">
      <span class="thx-fb__label">${esc(title)}</span>
      <p class="mcc-muted">对方还没有留下感谢卡。</p>
    </div>`;
  }
  return `<div class="thx-fb">
    <div class="thx-fb__head">
      ${avatar(user, 30)}
      <span class="thx-fb__label">${esc(title)}</span>
      <span class="thx-fb__time">${esc(timeText(fb.at))}</span>
    </div>
    ${moodChips(fb.moods)}
    <p class="thx-fb__card mcc-serif">${esc(fb.card || '有些感谢，不用说完。')}</p>
    <div class="thx-fb__ratings">${(fb.ratings || [])
      .map((r) => `<span class="thx-rate">${icon('check', 11)} ${esc(r)}</span>`)
      .join('')}</div>
  </div>`;
}

function timeText(iso) {
  if (!iso) return '';
  return fmtDateTime(iso);
}

export default {
  async render({ el, params }) {
    useCss();
    document.body.classList.remove('a6-detail');
    const id = params.id;
    let ex = null;
    let other = null;
    let busy = false;
    let done = false;
    const draft = { moods: [], ratings: [], card: '', public: false };

    el.innerHTML = `<div class="thx-page">
      <div class="thx-loading">
        <span class="mcc-skeleton thx-loading__card"></span>
        <span class="mcc-skeleton thx-loading__block"></span>
        <span class="mcc-skeleton thx-loading__block"></span>
      </div>
    </div>`;
    const page = el.querySelector('.thx-page');

    function backBar() {
      return `<header class="thx-head">
        <a class="mcc-icon-btn" href="#/exchange/${esc(id)}" aria-label="返回交换单">${icon('back', 20)}</a>
        <strong>交换完成</strong>
        <a class="mcc-icon-btn" href="#/memories" aria-label="打开纪念册">${icon('star', 20)}</a>
      </header>`;
    }

    function previewCard() {
      const mine = ex.mine || {};
      const theirs = ex.theirs || {};
      const moods = draft.moods.length ? draft.moods : ['交换纪念'];
      return `<section class="thx-card">
        <span class="thx-card__ribbon">EXCHANGE MEMORY</span>
        <div class="thx-card__people">
          <span class="thx-card__person">
            ${avatar(ex.myRole === 'requester' ? ex.requester : ex.responder, 44)}
            <small>${esc(((ex.myRole === 'requester' ? ex.requester : ex.responder) || {}).nickname || '我')}</small>
          </span>
          <span class="thx-card__swap">${icon('swap', 18)}</span>
          <span class="thx-card__person">
            ${avatar(other, 44)}
            <small>${esc((other || {}).nickname || '对方')}</small>
          </span>
        </div>
        <div class="thx-card__items">
          <span class="thx-card__item" style="${artStyle(mine.art)}">${esc((mine.art || {}).emoji || '📦')}</span>
          <span class="thx-card__arrow">⇄</span>
          <span class="thx-card__item" style="${artStyle(theirs.art)}">${esc((theirs.art || {}).emoji || '📦')}</span>
        </div>
        <p class="thx-card__quote mcc-serif" id="thx-preview-quote">${
          draft.card ? esc(draft.card) : '写一句话，留给这次交换，也留给对方。'
        }</p>
        ${moodChips(moods, 'thx-stickers--preview')}
        <span class="thx-card__date">${esc(fmtDateTime(ex.completedAt || new Date().toISOString()))}</span>
      </section>`;
    }

    function formHtml() {
      return `
        <form class="thx-form" id="thx-form" novalidate>
          <section class="thx-group">
            <h2>现在的心情</h2>
            <p class="thx-group__hint">可多选，会让感谢卡更有温度。</p>
            <div class="thx-options" data-group="moods">
              ${MOODS.map(
                (m) => `<button type="button" class="thx-option" data-value="${esc(m)}">
                  ${esc(m)}<i>${icon('check', 12)}</i>
                </button>`
              ).join('')}
            </div>
          </section>
          <section class="thx-group">
            <h2>这次交换怎么样</h2>
            <p class="thx-group__hint">评价会帮助其他同学判断，也能让对方被看见。</p>
            <div class="thx-options" data-group="ratings">
              ${RATINGS.map(
                (r) => `<button type="button" class="thx-option thx-option--rate" data-value="${esc(r)}">
                  ${esc(r)}<i>${icon('check', 12)}</i>
                </button>`
              ).join('')}
            </div>
          </section>
          <section class="thx-group">
            <div class="thx-group__row">
              <h2>写一张感谢卡</h2>
              <span class="thx-counter" id="thx-counter">0/${MAX_CARD}</span>
            </div>
            <textarea id="thx-text" class="thx-textarea" maxlength="${MAX_CARD}" rows="4"
              placeholder="谢谢你认真对待这件物品，也谢谢你愿意讲讲它的故事。"></textarea>
          </section>
          <section class="thx-group thx-group--switch">
            <div>
              <h2>公开到广场故事</h2>
              <p class="thx-group__hint">默认仅你们两位可见。公开后会以故事形式出现在广场，昵称与物品会展示给其他同学。</p>
            </div>
            <button type="button" class="thx-switch" id="thx-public" role="switch" aria-checked="false" aria-label="公开到广场故事">
              <span></span>
            </button>
          </section>
          <button class="mcc-btn mcc-btn--primary thx-submit" id="thx-submit" type="submit">生成我的感谢卡</button>
          <p class="thx-note">${icon('shield', 13)} 真名、学号与手机号不会公开；公开的故事也不会展示联系方式。</p>
        </form>`;
    }

    function resultHtml() {
      const mineFb = (ex.feedbacks && ex.feedbacks.mine) || null;
      const theirFb = (ex.feedbacks && ex.feedbacks.theirs) || null;
      const friendDone = (other && other.isFriend) || ex.friendDone;
      return `
        <section class="thx-result">
          <div class="thx-result__badge">${icon('check', 14)} 感谢卡已生成</div>
          <section class="thx-card thx-card--result">
            <span class="thx-card__ribbon">EXCHANGE MEMORY</span>
            <div class="thx-card__people">
              <span class="thx-card__person">${avatar(ex.myRole === 'requester' ? ex.requester : ex.responder, 44)}<small>我</small></span>
              <span class="thx-card__swap">${icon('swap', 18)}</span>
              <span class="thx-card__person">${avatar(other, 44)}<small>${esc((other || {}).nickname || '对方')}</small></span>
            </div>
            <div class="thx-card__items">
              <span class="thx-card__item" style="${artStyle((ex.mine || {}).art)}">${esc(((ex.mine || {}).art || {}).emoji || '📦')}</span>
              <span class="thx-card__arrow">⇄</span>
              <span class="thx-card__item" style="${artStyle((ex.theirs || {}).art)}">${esc(((ex.theirs || {}).art || {}).emoji || '📦')}</span>
            </div>
            <p class="thx-card__quote mcc-serif">${esc((mineFb && mineFb.card) || '这次交换，谢谢你。')}</p>
            ${moodChips((mineFb && mineFb.moods) || [])}
            <span class="thx-card__date">${esc(timeText((mineFb && mineFb.at) || ex.completedAt))}</span>
          </section>

          <div class="thx-result__actions">
            <button class="mcc-btn mcc-btn--primary" id="thx-friend" type="button" ${friendDone ? 'disabled' : ''}>
              ${friendDone ? '已经是好友' : '加 TA 为好友'}
            </button>
            <a class="mcc-btn mcc-btn--ghost" href="#/memories">去纪念册</a>
            <a class="mcc-btn mcc-btn--ghost" href="#/">回广场</a>
          </div>

          <div class="thx-feedbacks">
            ${feedbackBlock('我写给 TA', mineFb, ex.myRole === 'requester' ? ex.requester : ex.responder)}
            ${feedbackBlock('TA 写给我的', theirFb, other)}
          </div>
          ${
            (mineFb && mineFb.public) || (theirFb && theirFb.public)
              ? `<p class="thx-public-hint">${icon('star', 13)} 这次交换已作为公开故事出现在广场。</p>`
              : `<p class="thx-public-hint mcc-faint">${icon('shield', 13)} 感谢卡默认仅你们两位可见。</p>`
          }
        </section>`;
    }

    function paint() {
      if (!ex) return;
      const mineFb = ex.feedbacks && ex.feedbacks.mine;
      if (done || mineFb) {
        page.innerHTML = backBar() + resultHtml();
        bindResult();
        return;
      }
      if (ex.status !== 'completed') {
        page.innerHTML = `${backBar()}
          <div class="thx-blocked">
            <span class="thx-blocked__icon">${icon('clock', 28)}</span>
            <h2>交换还没完成</h2>
            <p>等双方都完成线下交付后，就可以互留感谢卡了。</p>
            <a class="mcc-btn mcc-btn--primary" href="#/exchange/${esc(id)}">回到交换单</a>
          </div>`;
        return;
      }
      page.innerHTML = `${backBar()}
        <div class="thx-intro">
          <p class="thx-kicker">交换完成 · 留下一张卡</p>
          <h1>把这次交换，写成一段记忆</h1>
        </div>
        ${previewCard()}
        ${formHtml()}`;
      bindForm();
    }

    function bindForm() {
      const form = page.querySelector('#thx-form');
      const text = page.querySelector('#thx-text');
      const counter = page.querySelector('#thx-counter');
      const quote = page.querySelector('#thx-preview-quote');
      const stickers = page.querySelector('.thx-stickers--preview');

      page.querySelectorAll('.thx-options[data-group]').forEach((group) => {
        const key = group.dataset.group;
        group.addEventListener('click', (event) => {
          const btn = event.target.closest('.thx-option');
          if (!btn) return;
          const value = btn.dataset.value;
          const idx = draft[key].indexOf(value);
          if (idx >= 0) draft[key].splice(idx, 1);
          else draft[key].push(value);
          btn.classList.toggle('is-on', idx < 0);
          if (key === 'moods') renderPreviewMoods();
        });
      });

      function renderPreviewMoods() {
        if (!stickers) return;
        const list = draft.moods.length ? draft.moods : ['交换纪念'];
        stickers.innerHTML = list.map((m) => `<span class="thx-sticker">${esc(m)}</span>`).join('');
      }

      text.addEventListener('input', () => {
        draft.card = text.value;
        counter.textContent = `${text.value.length}/${MAX_CARD}`;
        if (quote) quote.textContent = text.value || '写一句话，留给这次交换，也留给对方。';
      });

      const pub = page.querySelector('#thx-public');
      pub.addEventListener('click', () => {
        draft.public = !draft.public;
        pub.classList.toggle('is-on', draft.public);
        pub.setAttribute('aria-checked', String(draft.public));
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (busy) return;
        if (!draft.moods.length) {
          toast('先选一个此刻的心情');
          return;
        }
        busy = true;
        const submitBtn = page.querySelector('#thx-submit');
        submitBtn.disabled = true;
        submitBtn.textContent = '正在生成…';
        try {
          const res = await api.post(`/api/v1/exchanges/${id}/feedback`, {
            moods: draft.moods,
            ratings: draft.ratings,
            card: draft.card.trim(),
            public: draft.public,
          });
          ex = normalize(res) || ex;
          if (!ex.feedbacks || !ex.feedbacks.mine) {
            ex.feedbacks = Object.assign({}, ex.feedbacks, {
              mine: {
                moods: draft.moods,
                ratings: draft.ratings,
                card: draft.card.trim(),
                public: draft.public,
                at: new Date().toISOString(),
              },
            });
          }
          done = true;
          toast('感谢卡已生成', 'success');
          paint();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
          toast(err.message || '提交失败，请稍后再试', 'error');
          submitBtn.disabled = false;
          submitBtn.textContent = '生成我的感谢卡';
        } finally {
          busy = false;
        }
      });
    }

    function bindResult() {
      const btn = page.querySelector('#thx-friend');
      if (!btn || !other) return;
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          const res = await api.post(`/api/v1/users/${other.id}/friend`);
          other.isFriend = true;
          btn.textContent = '已经是好友';
          toast(res && res.already ? '你们已经是好友了' : '已成为好友', 'success');
        } catch (err) {
          btn.disabled = false;
          toast(err.message || '加好友失败', 'error');
        }
      });
    }

    try {
      const raw = await api.get(`/api/v1/exchanges/${id}`);
      ex = normalize(raw);
      if (!ex || !ex.id) throw new Error('交换单不存在');
      other = ex.other || (ex.myRole === 'requester' ? ex.responder : ex.requester) || null;
      paint();
    } catch (err) {
      page.innerHTML = `${backBar()}
        <div class="thx-blocked">
          <span class="thx-blocked__icon">${icon('bell', 28)}</span>
          <h2>感谢卡没能打开</h2>
          <p>${esc(err.message || '请稍后再试')}</p>
          <a class="mcc-btn mcc-btn--ghost" href="#/memories">去纪念册看看</a>
        </div>`;
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
