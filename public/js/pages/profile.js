// A6 · 他人主页
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { artStyle, avatar, closeSheet, esc, sheet, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-profile-css';
const CSS_HREF = '/css/pages/profile.css';
const REPORT_REASONS = ['虚假信息', '骚扰或辱骂', '疑似诈骗', '其他'];

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function itemCard(item) {
  const art = item.art || {};
  const exchanged = item.status === 'exchanged';
  return `<a class="prof-item ${exchanged ? 'is-out' : ''}" href="#/item/${esc(item.id)}">
    <span class="prof-item__art" style="${artStyle(art)}">
      <span>${esc(art.emoji || '📦')}</span>
      ${item.surprise ? '<i class="prof-item__flag">惊喜</i>' : ''}
      ${exchanged ? '<i class="prof-item__out">已换出</i>' : ''}
    </span>
    <strong class="prof-item__title">${esc(item.title || '')}</strong>
    <span class="prof-item__meta">${esc(item.condition || '')}${item.campus ? ` · ${esc(item.campus)}` : ''}</span>
  </a>`;
}

export default {
  async render({ el, params }) {
    useCss();
    document.body.classList.remove('a6-detail');
    const id = params.id;
    let data = null;
    let user = null;
    let tab = 'items';
    let reportReason = '';
    let reportDetail = '';

    el.innerHTML = `<div class="prof-page">
      <header class="prof-head">
        <a class="mcc-icon-btn" href="#/friends" aria-label="返回">${icon('back', 20)}</a>
        <strong>个人主页</strong>
        <span id="prof-more">${icon('more', 20)}</span>
      </header>
      <div class="prof-loading">
        <span class="mcc-skeleton prof-loading__hero"></span>
        <span class="mcc-skeleton prof-loading__grid"></span>
      </div>
    </div>`;
    const page = el.querySelector('.prof-page');

    function actionHtml() {
      if (!user) return '';
      if (user.isMe) {
        return `<div class="prof-actions">
          <a class="mcc-btn mcc-btn--ghost" href="#/me">这是你自己的主页</a>
          <a class="mcc-btn mcc-btn--primary" href="#/publish">发布一件闲置</a>
        </div>`;
      }
      return `<div class="prof-actions">
        <button class="mcc-btn mcc-btn--ghost ${user.isFollowed ? 'is-on' : ''}" id="prof-follow" type="button">
          ${user.isFollowed ? '已关注' : '关注 TA'}
        </button>
        <button class="mcc-btn mcc-btn--primary" id="prof-friend" type="button" ${user.isFriend ? 'disabled' : ''}>
          ${user.isFriend ? '已经是好友' : '加为好友'}
        </button>
      </div>`;
    }

    function gridHtml() {
      const list = (tab === 'items' ? data.items : data.wishes) || [];
      if (!list.length) {
        return `<div class="prof-grid-empty">
          <span>${icon(tab === 'items' ? 'home' : 'heart', 26)}</span>
          <p>${tab === 'items' ? 'TA 还没有发布闲置' : 'TA 还没有公开心愿'}</p>
        </div>`;
      }
      return `<div class="prof-grid">${list.map(itemCard).join('')}</div>`;
    }

    function paint() {
      const meta = [user.college, user.grade, user.campus].filter(Boolean).join(' · ');
      const interests = user.interests || [];
      page.innerHTML = `
        <header class="prof-head">
          <button class="mcc-icon-btn" id="prof-back" type="button" aria-label="返回">${icon('back', 20)}</button>
          <strong>个人主页</strong>
          <button class="mcc-icon-btn" id="prof-more-btn" type="button" aria-label="更多">${icon('more', 20)}</button>
        </header>

        <section class="prof-hero">
          <div class="prof-hero__top">
            ${avatar(user, 68)}
            <div class="prof-hero__who">
              <h1>${esc(user.nickname || '同学')}
                ${user.verified ? `<span class="prof-verified" title="学生已认证">${icon('shield', 13)}</span>` : ''}
              </h1>
              <p>${esc(meta || '南山大学')}</p>
              <span class="prof-joined">${esc((user.school || '南山大学') + ' · ' + joinedText(user.joinedAt))}</span>
            </div>
          </div>
          ${user.bio ? `<p class="prof-bio">${esc(user.bio)}</p>` : ''}
          ${
            interests.length
              ? `<div class="prof-tags">${interests
                  .map((t) => `<span>${esc(t)}</span>`)
                  .join('')}</div>`
              : ''
          }
          <div class="prof-stats">
            <div><strong class="mcc-num">${Number(user.exchangeCount || 0)}</strong><small>次交换</small></div>
            <div><strong class="mcc-num">${Number(user.thanksCount || 0)}</strong><small>张感谢卡</small></div>
            <div><strong class="mcc-num">${(data.items || []).length}</strong><small>件闲置</small></div>
          </div>
          ${actionHtml()}
        </section>

        <div class="prof-tabs" role="tablist">
          <button class="prof-tab ${tab === 'items' ? 'is-on' : ''}" data-tab="items" type="button" role="tab"
            aria-selected="${tab === 'items'}">闲置 ${(data.items || []).length ? `<i>${data.items.length}</i>` : ''}</button>
          <button class="prof-tab ${tab === 'wishes' ? 'is-on' : ''}" data-tab="wishes" type="button" role="tab"
            aria-selected="${tab === 'wishes'}">心愿 ${(data.wishes || []).length ? `<i>${data.wishes.length}</i>` : ''}</button>
        </div>
        <div id="prof-grid-wrap">${gridHtml()}</div>
        <p class="prof-note">${icon('shield', 12)} 真名、学号与联系方式不会公开。</p>
      `;
      bind();
    }

    function joinedText(iso) {
      if (!iso) return '刚加入';
      const d = new Date(iso);
      return `${d.getFullYear()} 年加入`;
    }

    function bind() {
      const back = page.querySelector('#prof-back');
      if (back) {
        back.addEventListener('click', () => {
          if (history.length > 1) history.back();
          else location.hash = '#/friends';
        });
      }

      const more = page.querySelector('#prof-more-btn');
      if (more) {
        more.addEventListener('click', () => {
          if (!user || user.isMe) {
            toast('这是你自己的主页');
            return;
          }
          const wrap = document.createElement('div');
          wrap.innerHTML = `
            <button class="prof-menu-item" data-menu="report" type="button">${icon('bell', 17)} 举报这个用户</button>`;
          wrap.addEventListener('click', (event) => {
            if (event.target.closest('[data-menu="report"]')) {
              closeSheet();
              openReport();
            }
          });
          sheet({ title: '更多操作', body: wrap });
        });
      }

      page.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          tab = btn.dataset.tab;
          paint();
        });
      });

      const follow = page.querySelector('#prof-follow');
      if (follow) {
        follow.addEventListener('click', async () => {
          follow.disabled = true;
          try {
            const res = await api.post(`/api/v1/users/${id}/follow`);
            user.isFollowed = !!(res && res.followed);
            toast(user.isFollowed ? '已关注' : '已取消关注', 'success');
            paint();
          } catch (err) {
            follow.disabled = false;
            toast(err.message || '操作失败', 'error');
          }
        });
      }

      const friend = page.querySelector('#prof-friend');
      if (friend) {
        friend.addEventListener('click', async () => {
          if (friend.disabled) return;
          friend.disabled = true;
          try {
            const res = await api.post(`/api/v1/users/${id}/friend`);
            user.isFriend = true;
            toast(res && res.already ? '你们已经是好友了' : '已成为好友', 'success');
            paint();
          } catch (err) {
            friend.disabled = false;
            toast(err.message || '加好友失败', 'error');
          }
        });
      }
    }

    function openReport() {
      reportReason = '';
      reportDetail = '';
      const body = document.createElement('div');
      body.className = 'prof-report';
      body.innerHTML = `
        <p class="prof-report__hint">选择原因，管理员会核实处理。恶意举报也会影响你的账号信用。</p>
        <div class="prof-report__reasons">
          ${REPORT_REASONS.map(
            (r) => `<button type="button" class="prof-reason" data-reason="${esc(r)}">${esc(r)}</button>`
          ).join('')}
        </div>
        <textarea class="prof-report__text" id="prof-report-text" maxlength="200" rows="3"
          placeholder="补充说明（选填）"></textarea>
        <p class="prof-report__error" id="prof-report-error"></p>`;
      const wrap = sheet({
        title: `举报 ${user.nickname || '该用户'}`,
        body,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '提交举报',
            variant: 'danger',
            keepOpen: true,
            onClick: async () => {
              const errorEl = wrap.querySelector('#prof-report-error');
              if (!reportReason) {
                errorEl.textContent = '请选择一个举报原因';
                return;
              }
              errorEl.textContent = '';
              try {
                await api.post('/api/v1/reports', {
                  targetType: 'user',
                  targetId: user.id,
                  reason: reportReason,
                  detail: reportDetail.trim(),
                });
                closeSheet();
                toast('举报已提交，我们会尽快核实', 'success');
              } catch (err) {
                errorEl.textContent = err.message || '提交失败';
              }
            },
          },
        ],
        onMount(root) {
          root.querySelectorAll('[data-reason]').forEach((btn) => {
            btn.addEventListener('click', () => {
              reportReason = btn.dataset.reason;
              root.querySelectorAll('[data-reason]').forEach((b) => {
                b.classList.toggle('is-on', b === btn);
              });
              const errorEl = root.querySelector('#prof-report-error');
              if (errorEl) errorEl.textContent = '';
            });
          });
          const text = root.querySelector('#prof-report-text');
          text.addEventListener('input', () => {
            reportDetail = text.value;
          });
        },
      });
    }

    try {
      data = await api.get(`/api/v1/users/${id}`);
      user = data.user;
      if (!user) throw new Error('用户不存在');
      paint();
    } catch (err) {
      page.innerHTML = `
        <header class="prof-head">
          <a class="mcc-icon-btn" href="#/friends" aria-label="返回">${icon('back', 20)}</a>
          <strong>个人主页</strong>
          <span style="width:36px"></span>
        </header>
        <div class="prof-blocked">
          <span class="prof-blocked__icon">${icon('user', 28)}</span>
          <h2>没有找到这位同学</h2>
          <p>${esc(err.message || '主页可能已关闭，或链接不正确。')}</p>
          <a class="mcc-btn mcc-btn--primary" href="#/friends">看看我的好友</a>
        </div>`;
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
