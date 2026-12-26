// 发布页（OWNER: A5）
// 闲置 / 心愿双模式表单：类型分段切换、emoji + 渐变封面选择、完整校验、
// 提交 POST /items（敏感词 → 审核 pending）、NEED_VERIFY 拦截、成功弹层跳转详情。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  artTile,
  topBar,
  fieldHTML,
  isVerified,
  verifyGuard,
  handleApiError,
  sheet,
  toast,
} from '../core/ui.js';

const EMOJIS = ['📖', '📷', '⌨️', '☕', '🎸', '🪴', '🧣', '📚', '🛹', '🕯️', '🎒', '💡'];
const CONDITIONS = ['全新', '9成新', '8成新', '7成新', '有使用痕迹', '不限'];
const FALLBACK_CAMPUSES = ['东校区', '西校区', '北校区'];
const FALLBACK_CATS = ['电子产品', '书籍教材', '衣物鞋包', '生活用品', '运动户外', '兴趣好物'];
const FALLBACK_PALETTES = [
  { from: '#E9D9C6', to: '#D3B393' },
  { from: '#DCEBD8', to: '#A9CBA0' },
  { from: '#F6D7B8', to: '#E7A97C' },
  { from: '#F7E0CE', to: '#DEB08B' },
  { from: '#E6E1D6', to: '#C0B7A4' },
  { from: '#D9E6D6', to: '#B8C9AE' },
];

let detach = null;

export default {
  async render({ el, query }) {
    if (typeof detach === 'function') detach();

    const meta = store.get('meta') || {};
    const me = store.get('me');
    const categories = meta.categories?.length ? meta.categories.map((c) => c.name) : FALLBACK_CATS;
    const campuses = meta.campuses?.length ? meta.campuses : FALLBACK_CAMPUSES;
    const palettes = meta.palettes?.length ? meta.palettes : FALLBACK_PALETTES;

    const state = {
      kind: query.kind === 'wish' ? 'wish' : 'item',
      form: {
        title: '',
        category: '',
        condition: '9成新',
        campus: me?.campus || campuses[0] || '东校区',
        timeSlot: '',
        story: '',
        want: '',
        flaws: '',
        openToOther: true,
        surprise: false,
      },
      art: { emoji: EMOJIS[0], from: palettes[0].from, to: palettes[0].to },
      errors: {},
      submitting: false,
    };

    const isWish = () => state.kind === 'wish';

    const syncHash = () => {
      history.replaceState(null, '', `#/publish?kind=${state.kind}`);
    };

    const copy = () =>
      isWish()
        ? {
            titlePh: '例如：想换一盏不刺眼的护眼台灯',
            titleLabel: '心愿标题',
            storyLabel: '心愿缘由',
            storyPh: '为什么想要它？说说你的场景，帮同学找到对的物件…',
            wantLabel: '我能提供',
            wantPh: '例如：一套桌游 / 手冲咖啡体验',
            submitText: '发布心愿',
          }
        : {
            titlePh: '例如：旧版《小王子》中英双语',
            titleLabel: '物品名称',
            storyLabel: '物品故事',
            storyPh: '讲讲它的来历、成色和使用痕迹，让故事成为交换的理由…',
            wantLabel: '想换什么',
            wantPh: '例如：一本你读过并愿意推荐的书',
            submitText: '发布闲置',
          };

    const paint = () => {
      const c = copy();
      const errs = state.errors;
      const locked = me && !isVerified(me);
      el.innerHTML = `
        <div class="mcc-publish">
          ${topBar({ title: isWish() ? '发布心愿' : '发布闲置', fallback: '/' })}
          ${
            locked
              ? `<div class="mcc-container mcc-publish__locked">
                  <div class="mcc-guard mcc-publish__guard">
                    <div class="mcc-guard__ico">${icon('shield', 30)}</div>
                    <p class="mcc-guard__desc">完成学生认证后才能发布。校园邮箱 + 学生证即可，通常 1 个工作日内完成。</p>
                    <ul class="mcc-guard__list">
                      <li>${icon('checkCircle', 16)}同校身份，交换更放心</li>
                      <li>${icon('checkCircle', 16)}发布、聊天、交换全部解锁</li>
                    </ul>
                    <a class="mcc-btn mcc-btn--primary mcc-btn--block mcc-publish__guard-btn" href="#/verify">去认证</a>
                  </div>
                </div>`
              : `<form id="publish-form" novalidate>
                  <div class="mcc-form-card">
                    <div class="mcc-seg" role="tablist" aria-label="发布类型">
                      <button type="button" class="mcc-seg__btn ${!isWish() ? 'is-active' : ''}" data-kind="item">
                        ${icon('gift', 17)}闲置物品
                      </button>
                      <button type="button" class="mcc-seg__btn ${isWish() ? 'is-active' : ''}" data-kind="wish">
                        ${icon('star', 17)}心愿求换
                      </button>
                    </div>
                  </div>

                  <div class="mcc-form-card">
                    <h2 class="mcc-form-card__title">选个封面</h2>
                    <div class="mcc-publish__preview-wrap">
                      <div class="mcc-publish__preview" id="art-preview">${artTile(state.art, 'mcc-art--card')}</div>
                      <p class="mcc-publish__preview-tip">渐变 + Emoji 就是你的物品图，<br/>无需拍照也能很好看</p>
                    </div>
                    <div class="mcc-emoji-grid" id="emoji-grid">
                      ${EMOJIS.map(
                        (e) => `<button type="button" class="mcc-emoji-opt ${state.art.emoji === e ? 'is-active' : ''}"
                          data-emoji="${e}" aria-label="选择表情 ${e}">${e}</button>`
                      ).join('')}
                    </div>
                    <div class="mcc-palette-grid mcc-publish__palettes" id="palette-grid">
                      ${palettes
                        .map(
                          (p, i) => `<button type="button" class="mcc-palette-opt ${
                            state.art.from === p.from ? 'is-active' : ''
                          }" data-from="${p.from}" data-to="${p.to}" aria-label="配色 ${i + 1}"
                            style="background:linear-gradient(135deg,${p.from},${p.to})"></button>`
                        )
                        .join('')}
                    </div>
                  </div>

                  <div class="mcc-form-card">
                    <h2 class="mcc-form-card__title">基本信息</h2>
                    ${fieldHTML({
                      label: c.titleLabel,
                      required: true,
                      error: errs.title,
                      control: `<input class="mcc-input" data-field="title" maxlength="30" value="${esc(
                        state.form.title
                      )}" placeholder="${esc(c.titlePh)}" autocomplete="off" />`,
                    })}
                    ${fieldHTML({
                      label: '分类',
                      required: true,
                      error: errs.category,
                      control: `<select class="mcc-select" data-field="category" aria-label="分类">
                        <option value="" ${state.form.category ? '' : 'selected'} disabled>选择分类</option>
                        ${categories
                          .map(
                            (name) =>
                              `<option value="${esc(name)}" ${state.form.category === name ? 'selected' : ''}>${esc(
                                name
                              )}</option>`
                          )
                          .join('')}
                      </select>`,
                    })}
                    <div class="mcc-field-row">
                      ${fieldHTML({
                        label: isWish() ? '成色要求' : '成色',
                        control: `<select class="mcc-select" data-field="condition">
                          ${CONDITIONS.map(
                            (x) =>
                              `<option value="${esc(x)}" ${state.form.condition === x ? 'selected' : ''}>${esc(x)}</option>`
                          ).join('')}
                        </select>`,
                      })}
                      ${fieldHTML({
                        label: '交接校区',
                        control: `<select class="mcc-select" data-field="campus">
                          ${campuses
                            .map(
                              (x) =>
                                `<option value="${esc(x)}" ${state.form.campus === x ? 'selected' : ''}>${esc(x)}</option>`
                            )
                            .join('')}
                        </select>`,
                      })}
                    </div>
                    ${fieldHTML({
                      label: '方便交接时间',
                      hint: '选填，例如：工作日下午 / 周末上午',
                      control: `<input class="mcc-input" data-field="timeSlot" maxlength="30" value="${esc(
                        state.form.timeSlot
                      )}" placeholder="工作日下午 / 周末上午" />`,
                    })}
                  </div>

                  <div class="mcc-form-card">
                    <h2 class="mcc-form-card__title">交换故事</h2>
                    ${fieldHTML({
                      label: c.storyLabel,
                      required: true,
                      error: errs.story,
                      control: `<textarea class="mcc-textarea" data-field="story" maxlength="300" rows="4"
                        placeholder="${esc(c.storyPh)}">${esc(state.form.story)}</textarea>`,
                    })}
                    ${fieldHTML({
                      label: c.wantLabel,
                      required: isWish(),
                      error: errs.want,
                      control: `<input class="mcc-input" data-field="want" maxlength="60" value="${esc(
                        state.form.want
                      )}" placeholder="${esc(c.wantPh)}" />`,
                    })}
                    ${
                      !isWish()
                        ? fieldHTML({
                            label: '小瑕疵（选填）',
                            hint: '如实标注瑕疵，交换后更省心',
                            control: `<input class="mcc-input" data-field="flaws" maxlength="60" value="${esc(
                              state.form.flaws
                            )}" placeholder="例如：书角轻微磨损" />`,
                          })
                        : ''
                    }
                    <label class="mcc-switch-row">
                      <span class="mcc-switch-row__text">
                        <span class="mcc-switch-row__title">开放其他交换方式</span>
                        <span class="mcc-switch-row__desc">允许同学提出你没想到的交换建议</span>
                      </span>
                      <span class="mcc-switch">
                        <input type="checkbox" data-field="openToOther" ${state.form.openToOther ? 'checked' : ''} />
                        <span class="mcc-switch__track"><span class="mcc-switch__thumb"></span></span>
                      </span>
                    </label>
                    <label class="mcc-switch-row">
                      <span class="mcc-switch-row__text">
                        <span class="mcc-switch-row__title">惊喜换</span>
                        <span class="mcc-switch-row__desc">开启后进入惊喜换池，收到一份意外好物</span>
                      </span>
                      <span class="mcc-switch">
                        <input type="checkbox" data-field="surprise" ${state.form.surprise ? 'checked' : ''} />
                        <span class="mcc-switch__track"><span class="mcc-switch__thumb"></span></span>
                      </span>
                    </label>
                  </div>

                  <div class="mcc-publish__submit">
                    <button type="submit" class="mcc-btn mcc-btn--primary mcc-btn--block mcc-publish__btn" id="publish-submit"
                      ${state.submitting ? 'disabled' : ''}>
                      ${state.submitting ? '发布中…' : c.submitText}
                    </button>
                    <p class="mcc-publish__agree">
                      发布即表示同意<a class="mcc-publish__link" href="#/me">《校园交换公约》</a>，物品仅限同校当面交接
                    </p>
                  </div>
                </form>`
          }
        </div>`;
      bindEvents();
      if (locked) verifyGuard();
    };

    const refreshArtPreview = () => {
      const wrap = el.querySelector('#art-preview');
      if (wrap) wrap.innerHTML = artTile(state.art, 'mcc-art--card');
    };

    const setError = (field, message) => {
      state.errors[field] = message || '';
      const wrap = el.querySelector(`#fwrap-${field}`);
      if (wrap) {
        wrap.classList.toggle('has-error', !!message);
        let errEl = wrap.querySelector('.mcc-field__error');
        if (message) {
          if (!errEl) {
            errEl = document.createElement('span');
            errEl.className = 'mcc-field__error';
            wrap.appendChild(errEl);
          }
          errEl.textContent = message;
        } else if (errEl) {
          errEl.remove();
        }
      }
    };

    const validate = () => {
      const f = state.form;
      let firstBad = '';
      const set = (field, msg) => {
        setError(field, msg);
        if (msg && !firstBad) firstBad = field;
      };
      set('title', !f.title.trim() ? '请填写标题' : f.title.trim().length < 2 ? '标题至少 2 个字' : '');
      set('category', !f.category ? '请选择分类' : '');
      set('story', !f.story.trim() ? '请填写故事' : f.story.trim().length < 10 ? '故事至少 10 个字' : '');
      set('want', isWish() && !f.want.trim() ? '请填写你能提供的东西' : '');
      return firstBad;
    };

    const submit = async () => {
      const bad = validate();
      if (bad) {
        toast('还有信息需要补充', 'error');
        el.querySelector(`[data-field="${bad}"]`)?.focus();
        return;
      }
      if (state.submitting) return;
      state.submitting = true;
      const btn = el.querySelector('#publish-submit');
      if (btn) {
        btn.disabled = true;
        btn.classList.add('is-loading');
        btn.textContent = '发布中…';
      }
      const f = state.form;
      const payload = {
        kind: state.kind,
        title: f.title.trim(),
        category: f.category,
        condition: f.condition,
        campus: f.campus,
        timeSlot: f.timeSlot.trim(),
        story: f.story.trim(),
        want: f.want.trim(),
        flaws: f.flaws.trim(),
        openToOther: f.openToOther,
        surprise: f.surprise,
        art: { emoji: state.art.emoji, from: state.art.from, to: state.art.to },
      };
      try {
        const res = await api.post('/api/v1/items', payload);
        const created = res.item;
        const pending = res.review === 'pending';
        sheet({
          title: pending ? '已提交，等待审核' : '发布成功',
          body: `<div class="mcc-guard">
            <div class="mcc-guard__ico">${icon(pending ? 'clock' : 'checkCircle', 30)}</div>
            <p class="mcc-guard__desc">${
              pending
                ? '内容包含待审核信息，审核通过后会在广场展示。'
                : `你的${state.kind === 'wish' ? '心愿' : '闲置'}已经出现在广场上。`
            }</p>
          </div>`,
          actions: [
            {
              text: '查看我的发布',
              variant: 'primary',
              onClick: () => {
                location.hash = `#/item/${encodeURIComponent(created.id)}`;
              },
            },
            { text: '继续逛逛', variant: 'ghost' },
          ],
        });
      } catch (err) {
        handleApiError(err);
        state.submitting = false;
        if (btn) {
          btn.disabled = false;
          btn.classList.remove('is-loading');
          btn.textContent = copy().submitText;
        }
      }
    };

    const bindEvents = () => {
      const form = el.querySelector('#publish-form');
      if (!form) return;

      el.querySelectorAll('[data-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.kind = btn.dataset.kind;
          state.errors = {};
          syncHash();
          paint();
        });
      });

      el.querySelector('#emoji-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-emoji]');
        if (!btn) return;
        state.art.emoji = btn.dataset.emoji;
        el.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('is-active', b === btn));
        refreshArtPreview();
      });

      el.querySelector('#palette-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-from]');
        if (!btn) return;
        state.art.from = btn.dataset.from;
        state.art.to = btn.dataset.to;
        el.querySelectorAll('[data-from]').forEach((b) => b.classList.toggle('is-active', b === btn));
        refreshArtPreview();
      });

      form.addEventListener('input', (e) => {
        const field = e.target.dataset?.field;
        if (!field) return;
        state.form[field] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (state.errors[field]) setError(field, '');
      });
      form.addEventListener('change', (e) => {
        const field = e.target.dataset?.field;
        if (!field) return;
        state.form[field] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    };

    detach = () => {};
    paint();
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
