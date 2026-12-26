// 广场页（OWNER: A5）
// 吸顶品牌区 + 搜索入口 + 四 Tab + 六分类横滑 + 信任条/惊喜换 + 双列瀑布混合流。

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
  isVerified,
  categoryStyle,
} from '../core/ui.js';

const TABS = [
  { key: 'recommend', label: '推荐' },
  { key: 'items', label: '闲置' },
  { key: 'wishes', label: '心愿' },
  { key: 'stories', label: '故事' },
];

const FALLBACK_CATS = ['电子产品', '书籍教材', '衣物鞋包', '生活用品', '运动户外', '兴趣好物'];

let detach = null;

/* 非故事卡按奇偶分到两列，形成双列瀑布 */
function masonry(entries) {
  const left = [];
  const right = [];
  entries.forEach((entry, i) => {
    (i % 2 === 0 ? left : right).push(entry);
  });
  return `<div class="mcc-masonry-row">
    <div class="mcc-masonry-col">${left.map((e) => itemCard(e.data)).join('')}</div>
    <div class="mcc-masonry-col">${right.map((e) => itemCard(e.data)).join('')}</div>
  </div>`;
}

/* 推荐流：故事通栏插在分段卡片之间（fixtures 已按每约 5 条排布） */
function renderRecommend(entries) {
  const out = [];
  let buffer = [];
  const flush = () => {
    if (buffer.length) {
      out.push(masonry(buffer));
      buffer = [];
    }
  };
  entries.forEach((entry) => {
    if (entry.type === 'story') {
      flush();
      out.push(
        `<div class="mcc-feed-story"><div class="mcc-home__story-wrap">${storyCard(entry.data)}</div></div>`
      );
    } else {
      buffer.push(entry);
    }
  });
  flush();
  return out.join('');
}

function renderFeed(state) {
  if (state.loading) return skeletonCards(6);
  if (state.error) {
    return `<div class="mcc-container mcc-home__state">${errorState(state.error)}</div>`;
  }
  const entries = state.entries || [];
  if (!entries.length) {
    const isStory = state.tab === 'stories';
    return `<div class="mcc-container mcc-home__state">${emptyState({
      emoji: isStory ? '📖' : '🫧',
      title: isStory ? '还没有校园故事' : state.category ? `「${state.category}」下暂时没有内容` : '这里还空空的',
      desc: isStory ? '完成一次交换后，故事就会出现在这里。' : '换个分类或关键词看看，也可以发布第一件闲置。',
      actionText: isStory ? '去逛逛闲置' : '去发布',
      actionHref: isStory ? '#/explore' : '#/publish?kind=item',
    })}</div>`;
  }

  const showTopModules = state.tab === 'recommend' && !state.category;
  const top = showTopModules
    ? `<div class="mcc-trust">
        <span class="mcc-trust__ico">${icon('leaf', 18)}</span>
        <span class="mcc-grow mcc-home__trust-text">本周已有 <strong class="mcc-num">${
          state.stats?.weeklyHappy ?? 0
        }</strong> 次愉快交换 · <strong class="mcc-num">${
          state.stats?.verifiedUsers ?? 0
        }</strong> 位同学完成认证</span>
      </div>
      <a class="mcc-banner-entry" href="#/surprise" aria-label="进入惊喜换">
        <span class="mcc-banner-entry__ico" aria-hidden="true">🎁</span>
        <span class="mcc-banner-entry__text">
          <span class="mcc-banner-entry__title">惊喜换 · 把选择交给缘分</span>
          <span class="mcc-banner-entry__desc">留下一个关键词，收到一份同校的意外好物</span>
        </span>
        <span class="mcc-banner-entry__arrow">${icon('arrow', 18)}</span>
      </a>`
    : '';

  let feed = '';
  if (state.tab === 'stories') {
    feed = `<div class="mcc-home__stories">${entries.map((e) => storyCard(e.data)).join('')}</div>`;
  } else if (state.tab === 'recommend') {
    feed = renderRecommend(entries);
  } else {
    feed = masonry(entries);
  }
  return `${top}${feed}`;
}

export default {
  async render({ el, query }) {
    if (typeof detach === 'function') detach();

    const meta = store.get('meta');
    const categories = meta?.categories?.length ? meta.categories.map((c) => c.name) : FALLBACK_CATS;
    const me = store.get('me');

    const state = {
      tab: TABS.some((t) => t.key === query.tab) ? query.tab : 'recommend',
      category: query.category || '',
      loading: true,
      error: '',
      entries: [],
      stats: null,
    };
    let requestSeq = 0;

    const syncHash = () => {
      const params = new URLSearchParams();
      if (state.tab !== 'recommend') params.set('tab', state.tab);
      if (state.category) params.set('category', state.category);
      const qs = params.toString();
      history.replaceState(null, '', `#/${qs ? `?${qs}` : ''}`);
    };

    const paintChrome = () => {
      const unread = store.get('unread') || 0;
      el.innerHTML = `
        <div class="mcc-home">
          <header class="mcc-home__header">
            <div class="mcc-home__bar mcc-container">
              <a class="mcc-home__brand" href="#/" aria-label="MyCampusCircle 广场首页">
                <span class="mcc-home__brand-mark">MCC</span>
                <span class="mcc-home__brand-name">MyCampusCircle</span>
              </a>
              <a class="mcc-icon-btn mcc-home__bell" href="#/notifications" aria-label="通知">
                ${icon('bell', 21)}
                <i class="mcc-home__bell-dot ${unread > 0 ? 'is-show' : ''}">${unread > 99 ? '99+' : unread}</i>
              </a>
            </div>
            <div class="mcc-container">
              <a class="mcc-searchbar mcc-home__search" href="#/explore" aria-label="去搜索">
                ${icon('search', 17)}
                <span class="mcc-home__search-ph">搜索物品、心愿或同学</span>
              </a>
            </div>
            <nav class="mcc-tabs" aria-label="广场内容分类">
              ${TABS.map(
                (t) =>
                  `<button type="button" class="mcc-tab2 ${state.tab === t.key ? 'is-active' : ''}" data-tab="${
                    t.key
                  }" aria-pressed="${state.tab === t.key}">${t.label}</button>`
              ).join('')}
            </nav>
          </header>

          <div class="mcc-chips mcc-home__cats" role="tablist" aria-label="按分类筛选">
            <button type="button" class="mcc-chip ${!state.category ? 'is-active' : ''}" data-cat="">
              ${icon('grid', 14)}<span>全部</span>
            </button>
            ${categories
              .map(
                (name) => `
              <button type="button" class="mcc-chip mcc-chip--cat ${state.category === name ? 'is-active' : ''}"
                data-cat="${esc(name)}" ${categoryStyle(name)} ${state.category === name ? 'aria-pressed="true"' : ''}>
                <span>${esc(name)}</span>
              </button>`
              )
              .join('')}
          </div>

          ${
            me && !isVerified(me)
              ? `<div class="mcc-notice-bar mcc-home__notice">
                  ${icon('shield', 17)}
                  <span class="mcc-notice-bar__text">完成学生认证后，才能发布、发起聊天与交换</span>
                  <a class="mcc-notice-bar__btn" href="#/verify">去认证</a>
                </div>`
              : ''
          }

          <div id="home-body" class="mcc-home__body">${renderFeed(state)}</div>
        </div>`;
    };

    const paintBody = () => {
      const body = el.querySelector('#home-body');
      if (body) body.innerHTML = renderFeed(state);
    };

    const load = async () => {
      const seq = ++requestSeq;
      state.loading = true;
      state.error = '';
      paintBody();
      const params = new URLSearchParams();
      params.set('tab', state.tab);
      if (state.category) params.set('category', state.category);
      try {
        const data = await api.get(`/api/v1/feed?${params.toString()}`);
        if (seq !== requestSeq) return;
        state.entries = data.entries || [];
        state.stats = data.stats || null;
        state.loading = false;
      } catch (err) {
        if (seq !== requestSeq) return;
        state.loading = false;
        state.error = err?.message || '广场加载失败，请稍后再试';
      }
      paintBody();
    };

    const onClick = (event) => {
      const tabBtn = event.target.closest('[data-tab]');
      if (tabBtn && el.contains(tabBtn)) {
        const next = tabBtn.dataset.tab;
        if (next === state.tab) return;
        state.tab = next;
        syncHash();
        paintChrome();
        load();
        return;
      }
      const catBtn = event.target.closest('[data-cat]');
      if (catBtn && el.contains(catBtn)) {
        const next = catBtn.dataset.cat || '';
        if (next === state.category) return;
        state.category = next;
        syncHash();
        paintChrome();
        load();
      }
    };

    el.addEventListener('click', onClick);
    detach = () => el.removeEventListener('click', onClick);

    paintChrome();
    load();
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
