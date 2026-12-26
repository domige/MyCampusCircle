// 发现页（OWNER: A5）
// 防抖搜索（300ms）+ 热门词 + 排序 chips + 校区/分类筛选 + 结果瀑布流与三态。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  itemCard,
  storyCard,
  skeletonCards,
  emptyState,
  errorState,
  categoryStyle,
} from '../core/ui.js';

const HOT_WORDS = ['教材', '胶片相机', '护眼台灯', '桌游', '手冲咖啡', '绿植'];
const SORTS = [
  { key: 'latest', label: '最新' },
  { key: 'hot', label: '最热' },
  { key: 'wish', label: '心愿优先' },
];
const FALLBACK_CAMPUSES = ['东校区', '西校区', '北校区'];
const FALLBACK_CATS = ['电子产品', '书籍教材', '衣物鞋包', '生活用品', '运动户外', '兴趣好物'];

let detach = null;

function resultLayout(entries) {
  const stories = entries.filter((e) => e.type === 'story');
  const goods = entries.filter((e) => e.type !== 'story');
  const left = [];
  const right = [];
  goods.forEach((entry, i) => (i % 2 === 0 ? left : right).push(entry));
  return `
    ${stories.length ? `<div class="mcc-explore__stories">${stories.map((e) => storyCard(e.data)).join('')}</div>` : ''}
    ${
      goods.length
        ? `<div class="mcc-masonry-row">
            <div class="mcc-masonry-col">${left.map((e) => itemCard(e.data)).join('')}</div>
            <div class="mcc-masonry-col">${right.map((e) => itemCard(e.data)).join('')}</div>
          </div>`
        : ''
    }`;
}

export default {
  async render({ el, query }) {
    if (typeof detach === 'function') detach();

    const meta = store.get('meta');
    const campuses = meta?.campuses?.length ? meta.campuses : FALLBACK_CAMPUSES;
    const categories = meta?.categories?.length ? meta.categories.map((c) => c.name) : FALLBACK_CATS;

    const state = {
      q: query.q || '',
      sort: SORTS.some((s) => s.key === query.sort) ? query.sort : 'latest',
      campus: query.campus || '',
      category: query.category || '',
      loading: true,
      error: '',
      entries: [],
    };
    let requestSeq = 0;
    let debounceTimer = null;

    const syncHash = () => {
      const params = new URLSearchParams();
      if (state.q) params.set('q', state.q);
      if (state.sort !== 'latest') params.set('sort', state.sort);
      if (state.campus) params.set('campus', state.campus);
      if (state.category) params.set('category', state.category);
      const qs = params.toString();
      history.replaceState(null, '', `#/explore${qs ? `?${qs}` : ''}`);
    };

    const paint = () => {
      const filtering = !!(state.q || state.campus || state.category);
      el.innerHTML = `
        <div class="mcc-explore">
          <header class="mcc-explore__header">
            <div class="mcc-container mcc-explore__title-row">
              <h1 class="mcc-explore__title">发现</h1>
              <span class="mcc-explore__subtitle">在同校的闲置与心愿里逛逛</span>
            </div>
            <div class="mcc-container">
              <div class="mcc-searchbar mcc-explore__searchbar">
                ${icon('search', 17)}
                <input id="explore-input" type="search" enterkeyhint="search" autocomplete="off"
                  placeholder="搜索物品、心愿、分类或同学" value="${esc(state.q)}" aria-label="搜索" />
                <button type="button" class="mcc-searchbar__clear" id="explore-clear"
                  aria-label="清空搜索" ${state.q ? '' : 'hidden'}>${icon('close', 12)}</button>
              </div>
            </div>
            <div class="mcc-chips mcc-explore__sorts" role="tablist" aria-label="排序方式">
              ${SORTS.map(
                (s) => `
                <button type="button" class="mcc-chip ${state.sort === s.key ? 'is-active' : ''}"
                  data-sort="${s.key}" aria-pressed="${state.sort === s.key}">${s.label}</button>`
              ).join('')}
            </div>
          </header>

          <section class="mcc-container mcc-explore__hot" id="explore-hot" ${filtering ? 'hidden' : ''}>
            <h2 class="mcc-explore__block-title">${icon('sparkles', 15)}大家都在搜</h2>
            <div class="mcc-explore__hot-words">
              ${HOT_WORDS.map(
                (w) => `
                <button type="button" class="mcc-explore__hot-word" data-q="${esc(w)}">
                  ${icon('search', 13)}<span>${esc(w)}</span>
                </button>`
              ).join('')}
            </div>
          </section>

          <div class="mcc-chips mcc-explore__row" aria-label="校区筛选">
            <button type="button" class="mcc-chip ${!state.campus ? 'is-active' : ''}" data-campus="">全部校区</button>
            ${campuses
              .map(
                (c) => `
              <button type="button" class="mcc-chip ${state.campus === c ? 'is-active' : ''}"
                data-campus="${esc(c)}">${esc(c)}</button>`
              )
              .join('')}
          </div>

          <div class="mcc-chips mcc-explore__row" aria-label="分类筛选">
            <button type="button" class="mcc-chip ${!state.category ? 'is-active' : ''}" data-cat="">全部分类</button>
            ${categories
              .map(
                (c) => `
              <button type="button" class="mcc-chip mcc-chip--cat ${state.category === c ? 'is-active' : ''}"
                data-cat="${esc(c)}" ${categoryStyle(c)}>${esc(c)}</button>`
              )
              .join('')}
          </div>

          <div class="mcc-container mcc-explore__meta" id="explore-meta"></div>
          <div id="explore-body" class="mcc-explore__body">${skeletonCards(6)}</div>
        </div>`;
    };

    const paintBody = () => {
      const body = el.querySelector('#explore-body');
      const metaBar = el.querySelector('#explore-meta');
      if (!body) return;
      if (state.loading) {
        body.innerHTML = skeletonCards(6);
        if (metaBar) metaBar.innerHTML = '';
        return;
      }
      if (state.error) {
        body.innerHTML = `<div class="mcc-explore__state">${errorState(state.error)}</div>`;
        if (metaBar) metaBar.innerHTML = '';
        return;
      }
      const total = state.entries.length;
      if (metaBar) {
        metaBar.innerHTML = total
          ? `<span class="mcc-explore__count">找到 <strong class="mcc-num">${total}</strong> 条校园好物与心愿</span>`
          : '';
      }
      if (!total) {
        body.innerHTML = `<div class="mcc-explore__state">${emptyState({
          emoji: '🔍',
          title: state.q ? `没有找到与「${state.q}」相关的内容` : '当前筛选下没有内容',
          desc: '试试更短的关键词，或清除校区 / 分类筛选。',
          actionText: '清除全部筛选',
          actionHref: '#/explore',
        })}</div>`;
        const resetLink = body.querySelector('.mcc-state__btn');
        if (resetLink) {
          resetLink.addEventListener('click', (e) => {
            e.preventDefault();
            state.q = '';
            state.sort = 'latest';
            state.campus = '';
            state.category = '';
            const input = el.querySelector('#explore-input');
            if (input) input.value = '';
            syncHash();
            updateChips();
            load();
          });
        }
        return;
      }
      body.innerHTML = resultLayout(state.entries);
    };

    /* 筛选变化时只更新 chip 激活态，不重建输入框（避免失焦） */
    const updateChips = () => {
      el.querySelectorAll('[data-sort]').forEach((b) => {
        const on = b.dataset.sort === state.sort;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      el.querySelectorAll('[data-campus]').forEach((b) => {
        b.classList.toggle('is-active', (b.dataset.campus || '') === state.campus);
      });
      el.querySelectorAll('[data-cat]').forEach((b) => {
        b.classList.toggle('is-active', (b.dataset.cat || '') === state.category);
      });
      const clearBtn = el.querySelector('#explore-clear');
      if (clearBtn) clearBtn.hidden = !state.q;
      const hot = el.querySelector('#explore-hot');
      if (hot) hot.hidden = !!(state.q || state.campus || state.category);
    };

    const load = async () => {
      const seq = ++requestSeq;
      state.loading = true;
      state.error = '';
      paintBody();
      const params = new URLSearchParams();
      if (state.q) params.set('q', state.q);
      params.set('sort', state.sort);
      if (state.campus) params.set('campus', state.campus);
      if (state.category) params.set('category', state.category);
      try {
        const data = await api.get(`/api/v1/feed?${params.toString()}`);
        if (seq !== requestSeq) return;
        state.entries = data.entries || [];
        state.loading = false;
      } catch (err) {
        if (seq !== requestSeq) return;
        state.loading = false;
        state.error = err?.message || '搜索失败，请稍后再试';
      }
      paintBody();
    };

    const onInput = (event) => {
      if (event.target.id !== 'explore-input') return;
      const value = event.target.value;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        state.q = value.trim();
        syncHash();
        updateChips();
        load();
      }, 300);
      const clearBtn = el.querySelector('#explore-clear');
      if (clearBtn) clearBtn.hidden = !value;
    };

    const onClick = (event) => {
      const clearBtn = event.target.closest('#explore-clear');
      if (clearBtn) {
        state.q = '';
        const input = el.querySelector('#explore-input');
        if (input) {
          input.value = '';
          input.focus();
        }
        syncHash();
        updateChips();
        load();
        return;
      }
      const hotBtn = event.target.closest('[data-q]');
      if (hotBtn && el.contains(hotBtn) && hotBtn.classList.contains('mcc-explore__hot-word')) {
        state.q = hotBtn.dataset.q;
        const input = el.querySelector('#explore-input');
        if (input) input.value = state.q;
        syncHash();
        updateChips();
        load();
        return;
      }
      const sortBtn = event.target.closest('[data-sort]');
      if (sortBtn && el.contains(sortBtn)) {
        state.sort = sortBtn.dataset.sort;
        syncHash();
        updateChips();
        load();
        return;
      }
      const campusBtn = event.target.closest('[data-campus]');
      if (campusBtn && el.contains(campusBtn)) {
        state.campus = campusBtn.dataset.campus || '';
        syncHash();
        updateChips();
        load();
        return;
      }
      const catBtn = event.target.closest('[data-cat]');
      if (catBtn && el.contains(catBtn)) {
        state.category = catBtn.dataset.cat || '';
        syncHash();
        updateChips();
        load();
      }
    };

    el.addEventListener('input', onInput);
    el.addEventListener('click', onClick);
    detach = () => {
      clearTimeout(debounceTimer);
      el.removeEventListener('input', onInput);
      el.removeEventListener('click', onClick);
    };

    paint();
    load();
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
