// 物品 / 心愿详情页（OWNER: A5）
// Hero 图 + 浮动导航 + 主体信息卡 + 主人卡 + 故事/想换/细节 + 评论追加 +
// 相关推荐 + 固定操作栏（收藏/点赞乐观更新、我想要/我可以换 → 建会话）+ 举报 Sheet。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  avatar,
  verifyBadge,
  artTile,
  itemWideCard,
  topBar,
  timeAgo,
  skeletonCards,
  errorState,
  toast,
  sheet,
  verifyGuard,
  handleApiError,
  categoryStyle,
} from '../core/ui.js';

const REPORT_REASONS = ['垃圾广告或营销引流', '疑似诈骗或违规交易', '违禁 / 不适宜物品', '辱骂或不友善内容', '其他问题'];

let detach = null;

function detailSkeleton() {
  return `${topBar({ title: '详情' })}
  <div class="mcc-item-skeleton">
    <div class="mcc-skeleton mcc-item-skeleton__hero"></div>
    <div class="mcc-container">
      <div class="mcc-skeleton mcc-skeleton--line" style="height:24px;width:72%"></div>
      <div class="mcc-skeleton mcc-skeleton--line short" style="margin-top:10px"></div>
      <div class="mcc-skeleton" style="height:96px;border-radius:16px;margin-top:16px"></div>
      <div class="mcc-skeleton" style="height:150px;border-radius:16px;margin-top:12px"></div>
    </div>
  </div>`;
}

function statusBadges(item) {
  const badges = [];
  if (item.kind === 'wish') badges.push('<span class="mcc-badge mcc-badge--wish">心愿</span>');
  if (item.review === 'pending') badges.push('<span class="mcc-badge mcc-badge--review">审核中</span>');
  if (item.status === 'reserved') badges.push('<span class="mcc-badge mcc-badge--reserved">已被预订</span>');
  if (item.status === 'exchanged') badges.push('<span class="mcc-badge mcc-badge--done">已交换</span>');
  if (item.surprise) badges.push(`<span class="mcc-badge mcc-badge--gold">${icon('gift', 12)}惊喜换</span>`);
  return badges.join('');
}

function infoRow(iconName, label, value) {
  if (!value) return '';
  return `<li class="mcc-item__info-row">
    <span class="mcc-item__info-ico">${icon(iconName, 17)}</span>
    <span class="mcc-item__info-label">${esc(label)}</span>
    <span class="mcc-item__info-value">${esc(value)}</span>
  </li>`;
}

function commentHTML(c) {
  const u = c.user || {};
  return `<li class="mcc-comment" data-comment-id="${esc(c.id)}">
    ${avatar(u, 38)}
    <div class="mcc-comment__main">
      <div class="mcc-comment__head">
        <span class="mcc-comment__name">${esc(u.nickname || '同校同学')}</span>
        ${verifyBadge(u)}
        <span class="mcc-comment__time mcc-grow" style="text-align:right">${timeAgo(c.createdAt)}</span>
      </div>
      <p class="mcc-comment__text">${esc(c.text)}</p>
    </div>
  </li>`;
}

export default {
  async render({ el, params }) {
    if (typeof detach === 'function') detach();
    const id = params.id;
    const me = store.get('me');

    el.innerHTML = detailSkeleton();

    let item = null;
    let related = [];
    let loading = true;
    let error = '';
    const busy = { like: false, fav: false, comment: false, cta: false };

    const load = async () => {
      loading = true;
      error = '';
      el.innerHTML = detailSkeleton();
      try {
        const data = await api.get(`/api/v1/items/${encodeURIComponent(id)}`);
        item = data.item;
        related = data.related || [];
        loading = false;
        paint();
      } catch (err) {
        loading = false;
        error = err?.message || '物品加载失败';
        el.innerHTML = `${topBar({ title: '详情', fallback: '/' })}
          <div class="mcc-container mcc-item__error">${errorState(error)}</div>`;
      }
    };

    const isMine = () => !!(item.mine || (me && item.owner && item.owner.id === me.id));
    const ctaDisabled = () => item.status === 'reserved' || item.status === 'exchanged';
    const ctaText = () => {
      if (isMine()) return '管理我的发布';
      if (item.status === 'reserved') return '已被预订';
      if (item.status === 'exchanged') return '已经交换完成';
      return item.kind === 'wish' ? '我可以换' : '我想要';
    };

    const paint = () => {
      if (!item) return;
      const owner = item.owner || {};
      el.innerHTML = `
        <div class="mcc-item mcc-has-actionbar">
          <div class="mcc-item__hero">
            ${artTile(item.art, 'mcc-art--hero')}
            ${topBar({
              title: '',
              transparent: true,
              fallback: '/',
              right: `<button type="button" class="mcc-icon-btn mcc-item__report" id="item-report"
                  aria-label="举报" style="background:color-mix(in srgb,var(--mcc-surface) 88%,transparent);box-shadow:var(--mcc-shadow-sm)">
                  ${icon('flag', 19)}</button>`,
            })}
            <div class="mcc-item__hero-badges">${statusBadges(item)}</div>
          </div>

          <div class="mcc-container mcc-item__main">
            <section class="mcc-item__title-card">
              <div class="mcc-item__tag-row">
                <span class="mcc-cat-tag" ${categoryStyle(item.category)}>${esc(item.category || '校园好物')}</span>
                ${item.condition ? `<span class="mcc-item__condition">${esc(item.condition)}</span>` : ''}
                ${item.kind === 'wish' ? '<span class="mcc-item__kind-note">心愿单</span>' : ''}
              </div>
              <h1 class="mcc-item__title">${esc(item.title)}</h1>
              <div class="mcc-item__sub">
                <span>${icon('clock', 13)}${timeAgo(item.createdAt)}发布</span>
                <span class="mcc-item__sub-dot">·</span>
                <span>${icon('pin', 13)}${esc(item.campus || '同校')}</span>
              </div>
            </section>

            <a class="mcc-item__owner mcc-card" href="#/u/${encodeURIComponent(owner.id || '')}">
              ${avatar(owner, 46)}
              <span class="mcc-grow mcc-item__owner-text">
                <span class="mcc-item__owner-name">
                  <span class="mcc-ellipsis">${esc(owner.nickname || '同校同学')}</span>
                  ${verifyBadge(owner)}
                </span>
                <span class="mcc-item__owner-meta mcc-ellipsis">
                  ${esc(owner.college || '')}${owner.grade ? ` · ${esc(owner.grade)}` : ''} · 交换 ${
        owner.exchangeCount ?? 0
      } 次 · 感谢 ${owner.thanksCount ?? 0}
                </span>
              </span>
              <span class="mcc-item__owner-go">${icon('arrow', 18)}</span>
            </a>

            ${
              item.story
                ? `<section class="mcc-card mcc-item__block">
                    <h2 class="mcc-item__block-title">${icon('book', 17)}${item.kind === 'wish' ? '心愿故事' : '物品故事'}</h2>
                    <p class="mcc-item__story">${esc(item.story)}</p>
                  </section>`
                : ''
            }

            ${
              item.want
                ? `<section class="mcc-card mcc-item__block mcc-item__want">
                    <h2 class="mcc-item__block-title">${icon('swap', 17)}${item.kind === 'wish' ? '希望收到' : '想换什么'}</h2>
                    <p class="mcc-item__want-text">${esc(item.want)}</p>
                    ${item.openToOther ? '<span class="mcc-item__open-note">开放其他有意思的交换方式</span>' : ''}
                  </section>`
                : ''
            }

            <section class="mcc-card mcc-item__block">
              <h2 class="mcc-item__block-title">${icon('info', 17)}交换细节</h2>
              <ul class="mcc-item__info">
                ${infoRow('star', '成色', item.condition)}
                ${infoRow('alert', '小瑕疵', item.flaws)}
                ${infoRow('clock', '方便时间', item.timeSlot)}
                ${infoRow('pin', '交接校区', item.campus)}
                ${item.surprise ? infoRow('gift', '惊喜换', '接受盲盒式惊喜交换') : ''}
              </ul>
            </section>

            <section class="mcc-card mcc-item__block mcc-item__comments">
              <h2 class="mcc-item__block-title">${icon('chat', 17)}留言 <span class="mcc-num mcc-item__count" id="comment-count">${
        (item.comments || []).length
      }</span></h2>
              <ul class="mcc-item__comment-list" id="comment-list">
                ${(item.comments || []).map(commentHTML).join('') || '<li class="mcc-item__no-comment">还没有留言，来说第一句吧～</li>'}
              </ul>
              <div class="mcc-comment-composer">
                <input class="mcc-input" id="comment-input" maxlength="200" placeholder="友善留言，交换从一句话开始" aria-label="留言内容" />
                <button type="button" class="mcc-btn mcc-btn--primary mcc-item__send" id="comment-send">发送</button>
              </div>
            </section>

            ${
              related.length
                ? `<section class="mcc-item__related">
                    <h2 class="mcc-sec-head__title mcc-item__related-title">${icon('grid', 17)}相关推荐</h2>
                    <div class="mcc-hscroll mcc-item__related-scroll">
                      ${related.map((r) => itemWideCard(r)).join('')}
                    </div>
                  </section>`
                : ''
            }
          </div>

          <div class="mcc-actionbar">
            <button type="button" class="mcc-actionbar__icon ${item.favorited ? 'is-active' : ''}" id="btn-fav"
              aria-pressed="${!!item.favorited}" aria-label="收藏">
              <span id="fav-ico" class="mcc-actionbar__ico">${icon('star', 23, { fill: !!item.favorited })}</span>
              <span class="mcc-num" id="fav-count">${item.favorites || 0}</span>
            </button>
            <button type="button" class="mcc-actionbar__icon ${item.liked ? 'is-active' : ''}" id="btn-like"
              aria-pressed="${!!item.liked}" aria-label="点赞">
              <span id="like-ico" class="mcc-actionbar__ico">${icon('heart', 23, { fill: !!item.liked })}</span>
              <span class="mcc-num" id="like-count">${item.likes || 0}</span>
            </button>
            <button type="button" class="mcc-btn mcc-btn--primary" id="btn-cta"
              ${ctaDisabled() || isMine() ? '' : ''}>
              ${esc(ctaText())}
            </button>
          </div>
        </div>`;
    };

    const updateActionCounts = () => {
      const likeCount = el.querySelector('#like-count');
      const favCount = el.querySelector('#fav-count');
      const likeBtn = el.querySelector('#btn-like');
      const favBtn = el.querySelector('#btn-fav');
      if (likeCount) likeCount.textContent = String(item.likes || 0);
      if (favCount) favCount.textContent = String(item.favorites || 0);
      if (likeBtn) {
        likeBtn.classList.toggle('is-active', !!item.liked);
        likeBtn.setAttribute('aria-pressed', String(!!item.liked));
        const ico = el.querySelector('#like-ico');
        if (ico) ico.innerHTML = icon('heart', 23, { fill: !!item.liked });
      }
      if (favBtn) {
        favBtn.classList.toggle('is-active', !!item.favorited);
        favBtn.setAttribute('aria-pressed', String(!!item.favorited));
        const ico = el.querySelector('#fav-ico');
        if (ico) ico.innerHTML = icon('star', 23, { fill: !!item.favorited });
      }
    };

    const toggleLike = async () => {
      if (busy.like || !item) return;
      busy.like = true;
      const prev = { liked: item.liked, likes: item.likes || 0 };
      item.liked = !item.liked;
      item.likes = Math.max(0, prev.likes + (item.liked ? 1 : -1));
      updateActionCounts();
      try {
        const res = await api.post(`/api/v1/items/${encodeURIComponent(id)}/like`, { liked: item.liked });
        if (res && typeof res.likes === 'number') item.likes = res.likes;
        updateActionCounts();
      } catch (err) {
        Object.assign(item, prev);
        updateActionCounts();
        handleApiError(err);
      } finally {
        busy.like = false;
      }
    };

    const toggleFav = async () => {
      if (busy.fav || !item) return;
      busy.fav = true;
      const prev = { favorited: item.favorited, favorites: item.favorites || 0 };
      item.favorited = !item.favorited;
      item.favorites = Math.max(0, prev.favorites + (item.favorited ? 1 : -1));
      updateActionCounts();
      toast(item.favorited ? '已加入收藏' : '已取消收藏', item.favorited ? 'success' : 'info');
      try {
        const res = await api.post(`/api/v1/items/${encodeURIComponent(id)}/favorite`, {
          favorited: item.favorited,
        });
        if (res && typeof res.favorites === 'number') item.favorites = res.favorites;
        updateActionCounts();
      } catch (err) {
        Object.assign(item, prev);
        updateActionCounts();
        handleApiError(err);
      } finally {
        busy.fav = false;
      }
    };

    const submitComment = async () => {
      const input = el.querySelector('#comment-input');
      const text = (input?.value || '').trim();
      if (!text) {
        toast('先写点内容再发送', 'info');
        input?.focus();
        return;
      }
      if (text.length > 200) {
        toast('留言不能超过 200 字', 'error');
        return;
      }
      if (busy.comment) return;
      busy.comment = true;
      const sendBtn = el.querySelector('#comment-send');
      sendBtn?.classList.add('is-loading');
      try {
        const res = await api.post(`/api/v1/items/${encodeURIComponent(id)}/comments`, { text });
        const comment = res.comment;
        item.comments = item.comments || [];
        item.comments.push(comment);
        const list = el.querySelector('#comment-list');
        if (list) {
          const empty = list.querySelector('.mcc-item__no-comment');
          if (empty) empty.remove();
          list.insertAdjacentHTML('beforeend', commentHTML(comment));
        }
        const counter = el.querySelector('#comment-count');
        if (counter) counter.textContent = String(item.comments.length);
        if (input) input.value = '';
        toast('留言已发布', 'success');
      } catch (err) {
        handleApiError(err);
      } finally {
        busy.comment = false;
        sendBtn?.classList.remove('is-loading');
      }
    };

    const startConversation = async () => {
      if (!verifyGuard()) return;
      if (busy.cta || ctaDisabled() || isMine()) {
        if (isMine()) location.hash = '#/me/items';
        return;
      }
      busy.cta = true;
      const ctaBtn = el.querySelector('#btn-cta');
      ctaBtn?.classList.add('is-loading');
      try {
        const res = await api.post('/api/v1/conversations', { itemId: id });
        const convId = res?.conversation?.id || res?.id || 'c1';
        toast('已为你打开会话', 'success');
        location.hash = `#/chat/${encodeURIComponent(convId)}`;
      } catch (err) {
        handleApiError(err);
        ctaBtn?.classList.remove('is-loading');
        busy.cta = false;
      }
    };

    const openReport = () => {
      let reason = REPORT_REASONS[0];
      sheet({
        title: '举报这条内容',
        body: `
          <div class="mcc-radio-list" id="report-reasons">
            ${REPORT_REASONS.map(
              (r, i) => `
              <button type="button" class="mcc-radio ${i === 0 ? 'is-active' : ''}" data-reason="${esc(r)}">
                <span>${esc(r)}</span><span class="mcc-radio__dot"></span>
              </button>`
            ).join('')}
          </div>
          <label class="mcc-field" style="margin-top:14px">
            <span class="mcc-field__label">补充说明（选填）</span>
            <textarea class="mcc-textarea" id="report-detail" rows="3" maxlength="200"
              placeholder="可以描述具体问题，帮助我们更快处理"></textarea>
          </label>`,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '提交举报',
            variant: 'danger',
            onClick: async () => {
              try {
                await api.post('/api/v1/reports', {
                  targetType: 'item',
                  targetId: id,
                  reason,
                  detail: (document.getElementById('report-detail')?.value || '').trim(),
                });
                toast('举报已提交，我们会尽快核实', 'success');
              } catch (err) {
                handleApiError(err);
              }
            },
          },
        ],
        onMount(wrap) {
          wrap.querySelectorAll('[data-reason]').forEach((btn) => {
            btn.addEventListener('click', () => {
              reason = btn.dataset.reason;
              wrap.querySelectorAll('.mcc-radio').forEach((b) => b.classList.remove('is-active'));
              btn.classList.add('is-active');
            });
          });
        },
      });
    };

    const onClick = (event) => {
      const report = event.target.closest('#item-report');
      if (report) {
        event.preventDefault();
        openReport();
        return;
      }
      if (event.target.closest('#btn-like')) {
        event.preventDefault();
        toggleLike();
        return;
      }
      if (event.target.closest('#btn-fav')) {
        event.preventDefault();
        toggleFav();
        return;
      }
      if (event.target.closest('#btn-cta')) {
        event.preventDefault();
        startConversation();
        return;
      }
      if (event.target.closest('#comment-send')) {
        event.preventDefault();
        submitComment();
      }
    };

    const onKeydown = (event) => {
      if (event.target.id === 'comment-input' && event.key === 'Enter') {
        event.preventDefault();
        submitComment();
      }
    };

    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKeydown);
    detach = () => {
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeydown);
    };

    load();
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
