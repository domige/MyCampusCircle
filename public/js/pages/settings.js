// A6 · 设置
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { avatar, confirmDialog, esc, sheet, toast } from '../core/ui.js';

const CSS_ID = 'mcc-a6-settings-css';
const CSS_HREF = '/css/pages/settings.css';

const POLICIES = [
  { value: 'all', label: '所有人', hint: '同校同学都可以发起聊天' },
  { value: 'friends', label: '仅好友', hint: '只有好友能给你发消息' },
  { value: 'none', label: '不接受', hint: '暂时不接收新的聊天' },
];

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function policyHtml(current) {
  return POLICIES.map(
    (p) => `<button type="button" class="set-policy ${current === p.value ? 'is-on' : ''}"
      data-policy="${p.value}" role="radio" aria-checked="${current === p.value}">
      <strong>${p.label}</strong><small>${p.hint}</small>
    </button>`
  ).join('');
}

function blockedRow(u) {
  return `<div class="set-blocked" data-blocked="${esc(u.id)}">
    ${avatar(u, 36)}
    <div class="set-blocked__info">
      <strong>${esc(u.nickname || '同学')}</strong>
      <small>${esc([u.college, u.grade].filter(Boolean).join(' · ') || '南山大学')}</small>
    </div>
    <button class="set-unblock" type="button" data-unblock="${esc(u.id)}">解除拉黑</button>
  </div>`;
}

function accountRow(u, isCurrent) {
  return `<button class="set-account ${isCurrent ? 'is-current' : ''}" type="button" data-account="${esc(u.id)}"
    ${isCurrent ? 'disabled' : ''}>
    ${avatar(u, 38)}
    <span class="set-account__info">
      <strong>${esc(u.nickname || '同学')}
        ${u.verified ? `<i class="set-verified" title="已认证">${icon('shield', 10)}</i>` : ''}
      </strong>
      <small>${esc([u.college, u.grade, u.campus].filter(Boolean).join(' · ') || '南山大学')}</small>
    </span>
    ${isCurrent ? '<span class="set-account__now">当前</span>' : `<span class="set-account__switch">切换</span>`}
  </button>`;
}

export default {
  async render({ el }) {
    useCss();
    document.body.classList.remove('a6-detail');
    el.innerHTML = `<div class="set-page">
      <header class="set-head">
        <a class="mcc-icon-btn" href="#/me" aria-label="返回我的">${icon('back', 20)}</a>
        <strong>设置</strong>
        <span class="set-head__space"></span>
      </header>
      <div id="set-body" class="set-body">
        <div class="set-skeleton"><span class="mcc-skeleton"></span><span class="mcc-skeleton"></span></div>
      </div>
    </div>`;

    const page = el.querySelector('.set-page');
    const body = page.querySelector('#set-body');
    let me = null;
    let accounts = [];
    let unauthorized = false;

    function renderPage() {
      body.innerHTML = `
        ${
          me
            ? `<section class="set-profile">
                <div class="set-profile__top">
                  ${avatar(me, 52)}
                  <div class="set-profile__who">
                    <strong>${esc(me.nickname || '同学')}</strong>
                    <span>${esc([me.college, me.grade, me.campus].filter(Boolean).join(' · ') || '南山大学')}</span>
                  </div>
                  <span class="set-badge ${me.verified ? 'is-ok' : 'is-wait'}">
                    ${me.verified ? '已认证' : me.verificationStatus === 'pending' ? '审核中' : '未认证'}
                  </span>
                </div>
                <dl class="set-private">
                  <div><dt>真名</dt><dd>${esc(me.realNameMasked || '仅自己可见')}</dd></div>
                  <div><dt>学号</dt><dd>${esc(me.studentNoMasked || '仅自己可见')}</dd></div>
                  <div><dt>邮箱</dt><dd>${esc(me.email || '—')}</dd></div>
                </dl>
                <p class="set-private__hint">${icon('shield', 12)} 这些信息不会公开展示，仅用于同校身份核验。</p>
              </section>`
            : `<section class="set-login">
                <span class="set-login__icon">${icon('user', 26)}</span>
                <h2>还没有登录</h2>
                <p>从下方选择一个演示账号，就能体验完整的交换流程。</p>
              </section>`
        }

        <section class="set-group">
          <header class="set-group__head">
            <h2>谁可以给我发消息</h2>
            <span class="set-group__hint">${me ? '修改后立即生效' : '登录后可修改'}</span>
          </header>
          <div class="set-policies" role="radiogroup" aria-label="消息权限">
            ${policyHtml(me ? me.messagePolicy || 'all' : 'all')}
          </div>
          ${me ? '' : '<div class="set-disabled-mask"></div>'}
        </section>

        <section class="set-group">
          <header class="set-group__head">
            <h2>黑名单</h2>
            <span class="set-group__hint">${me ? `${(me.blockedUsers || []).length} 人` : '—'}</span>
          </header>
          <div class="set-blocked-list">
            ${
              me && (me.blockedUsers || []).length
                ? me.blockedUsers.map(blockedRow).join('')
                : `<p class="set-empty-line">${me ? '没有被拉黑的同学。' : '登录后可查看。'}</p>`
            }
          </div>
        </section>

        <section class="set-group">
          <header class="set-group__head">
            <h2>切换演示账号</h2>
            <span class="set-group__hint">${accounts.length} 个</span>
          </header>
          <div class="set-accounts">
            ${
              accounts.length
                ? accounts.map((u) => accountRow(u, !!(me && me.id === u.id))).join('')
                : '<p class="set-empty-line">演示账号暂时不可用。</p>'
            }
          </div>
          <p class="set-group__note">切换账号会更新本机登录状态，并重新加载页面。</p>
        </section>

        <section class="set-group set-group--links">
          <a class="set-link" href="/admin.html" target="_blank" rel="noopener">
            <span class="set-link__icon">${icon('shield', 17)}</span>
            <span class="set-link__text"><strong>管理后台</strong><small>学生认证审核、内容与举报处理（A7）</small></span>
            ${icon('arrow', 16)}
          </a>
          <button class="set-link" type="button" id="set-report-help">
            <span class="set-link__icon">${icon('bell', 17)}</span>
            <span class="set-link__text"><strong>举报与申诉</strong><small>了解在哪里举报不合适的内容</small></span>
            ${icon('arrow', 16)}
          </button>
        </section>

        <section class="set-group">
          <header class="set-group__head"><h2>隐私说明</h2></header>
          <ul class="set-privacy">
            <li>真名、学号、手机号不会公开，仅管理端审核可见。</li>
            <li>聊天与交换记录仅你和对方可见；公开故事会展示昵称与物品。</li>
            <li>拉黑后，对方无法再给你发起聊天或查看你的主页动态。</li>
          </ul>
        </section>

        <div class="set-actions">
          <button class="mcc-btn mcc-btn--ghost" id="set-logout" type="button" ${me ? '' : 'disabled'}>退出登录</button>
          <button class="set-danger" id="set-deactivate" type="button" ${me ? '' : 'disabled'}>注销账号</button>
        </div>
      `;
      bind();
    }

    function bind() {
      body.querySelectorAll('[data-policy]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!me) {
            toast('请先登录');
            return;
          }
          const value = btn.dataset.policy;
          if (value === me.messagePolicy) return;
          const prev = me.messagePolicy;
          me.messagePolicy = value;
          body.querySelectorAll('[data-policy]').forEach((b) => {
            const on = b.dataset.policy === value;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-checked', String(on));
          });
          try {
            const res = await api.patch('/api/v1/me', { messagePolicy: value });
            if (res && res.me) me = res.me;
            toast('消息权限已更新', 'success');
          } catch (err) {
            me.messagePolicy = prev;
            body.querySelectorAll('[data-policy]').forEach((b) => {
              const on = b.dataset.policy === prev;
              b.classList.toggle('is-on', on);
              b.setAttribute('aria-checked', String(on));
            });
            toast(err.message || '保存失败', 'error');
          }
        });
      });

      body.querySelectorAll('[data-unblock]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const targetId = btn.dataset.unblock;
          btn.disabled = true;
          try {
            await api.post('/api/v1/me/block', { targetId, blocked: false });
            me.blockedUsers = (me.blockedUsers || []).filter((u) => u.id !== targetId);
            renderPage();
            toast('已解除拉黑', 'success');
          } catch (err) {
            btn.disabled = false;
            toast(err.message || '操作失败', 'error');
          }
        });
      });

      body.querySelectorAll('[data-account]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (btn.disabled) return;
          const userId = btn.dataset.account;
          const target = accounts.find((a) => a.id === userId);
          btn.disabled = true;
          try {
            const res = await api.post('/api/v1/auth/login', { userId });
            api.setToken(res.token);
            toast(`已切换为 ${(target && target.nickname) || '演示账号'}`, 'success');
            setTimeout(() => location.reload(), 400);
          } catch (err) {
            btn.disabled = false;
            toast(err.message || '切换失败', 'error');
          }
        });
      });

      const help = page.querySelector('#set-report-help');
      if (help) {
        help.addEventListener('click', () => {
          sheet({
            title: '在哪里举报',
            body: `<ul class="set-sheet-list">
              <li>聊天页右上角「更多」→ 举报</li>
              <li>他人主页右上角「更多」→ 举报</li>
              <li>物品详情页的「更多」菜单</li>
            </ul>
            <p class="mcc-muted" style="font-size:12px;line-height:1.7;margin-top:10px">
              举报会进入管理后台，由管理员核实处理；涉及交易纠纷时请同时反馈交换异常。</p>`,
          });
        });
      }

      const logout = page.querySelector('#set-logout');
      if (logout) {
        logout.addEventListener('click', () => {
          confirmDialog({
            title: '退出登录？',
            desc: '退出后需要重新选择账号才能继续交换。',
            confirmText: '退出',
            onConfirm: async () => {
              try {
                await api.post('/api/v1/auth/logout').catch(() => null);
              } finally {
                api.setToken('');
                location.hash = '#/';
                location.reload();
              }
            },
          });
        });
      }

      const deactivate = page.querySelector('#set-deactivate');
      if (deactivate) {
        deactivate.addEventListener('click', () => {
          confirmDialog({
            title: '确定注销账号？',
            desc: '注销后会退出登录，学生认证状态会失效；已发布的物品仍会保留。这个操作需要重新认证才能恢复。',
            confirmText: '确认注销',
            danger: true,
            onConfirm: async () => {
              try {
                await api.post('/api/v1/me/deactivate');
                api.setToken('');
                toast('账号已注销');
                location.hash = '#/';
                setTimeout(() => location.reload(), 400);
              } catch (err) {
                toast(err.message || '注销失败', 'error');
              }
            },
          });
        });
      }
    }

    try {
      const [meRes, demoRes] = await Promise.all([
        api.get('/api/v1/me').catch((err) => {
          if (err && (err.status === 401 || err.code === 'UNAUTHORIZED')) unauthorized = true;
          return null;
        }),
        api.get('/api/v1/auth/demo-accounts').catch(() => null),
      ]);
      me = meRes ? meRes.me : null;
      accounts = demoRes ? demoRes.accounts || [] : [];
      if (!me && !unauthorized) {
        throw new Error('设置加载失败');
      }
      renderPage();
    } catch (err) {
      body.innerHTML = `<div class="set-empty">
        <span class="set-empty__icon">${icon('bell', 28)}</span>
        <h2>设置没能打开</h2>
        <p>${esc(err.message || '请稍后再试')}</p>
        <button class="mcc-btn mcc-btn--ghost" id="set-retry" type="button">重新加载</button>
      </div>`;
      const retry = body.querySelector('#set-retry');
      if (retry) retry.addEventListener('click', () => location.reload());
      toast(err.message || '加载失败', 'error');
    }
  },
  unmount() {},
};
