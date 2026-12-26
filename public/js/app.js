// MyCampusCircle · App 外壳（OWNER: A5）
// 职责：启动鉴权、演示登录、底部 5 Tab、全量路由注册表（A5 直载 / A6 懒加载占位）、
//      全局返回与重试委托、Tabbar 未读红点、Service Worker 注册。

import { api } from './core/api.js';
import { store } from './core/store.js';
import { createRouter, goBack } from './core/router.js';
import { icon } from './core/icons.js';
import { esc, avatar, verifyBadge, topBar, emptyState, toast } from './core/ui.js';

window.MCC = Object.assign(window.MCC || {}, { api, store });

const view = document.getElementById('mcc-view');
const tabbar = document.getElementById('mcc-tabbar');

/* ============================================================
   底部导航
   ============================================================ */

const TAB_DEFS = [
  { key: 'home', tab: 'home', label: '广场', iconName: 'home', href: '#/' },
  { key: 'explore', tab: 'explore', label: '发现', iconName: 'compass', href: '#/explore' },
  { key: 'publish', tab: 'publish', label: '发布', iconName: 'plus', href: '#/publish?kind=item', publish: true },
  { key: 'messages', tab: 'messages', label: '消息', iconName: 'chat', href: '#/messages', dot: true },
  { key: 'me', tab: 'me', label: '我的', iconName: 'user', href: '#/me' },
];

tabbar.innerHTML = `<div class="mcc-tabbar__inner">
  ${TAB_DEFS.map(
    (t) => `
    <a class="mcc-tab${t.publish ? ' mcc-tab--publish' : ''}" data-tab="${t.tab}" href="${t.href}" aria-label="${t.label}">
      <span class="mcc-tab__ico">
        ${icon(t.iconName, t.publish ? 24 : 22)}
        ${t.dot ? '<i class="mcc-tab__dot" id="mcc-msg-dot" hidden aria-label="未读消息"></i>' : ''}
      </span>
      <span class="mcc-tab__label">${t.label}</span>
    </a>`
  ).join('')}
</div>`;

/* 仅 5 个 Tab 根路由显示底部导航；详情/发布/认证/通知及 A6 二级页全部隐藏 */
const TAB_ROOT = {
  '/': 'home',
  '/explore': 'explore',
  '/publish': 'publish',
  '/messages': 'messages',
  '/me': 'me',
};

function syncChrome(path) {
  const active = TAB_ROOT[path] || null;
  tabbar.hidden = !active;
  view.classList.toggle('mcc-view--plain', !active);
  tabbar.querySelectorAll('.mcc-tab').forEach((node) => {
    node.classList.toggle('is-active', node.dataset.tab === active);
    if (node.dataset.tab === 'publish' && active === 'publish') {
      node.setAttribute('aria-current', 'page');
    } else {
      node.removeAttribute('aria-current');
    }
  });
}

function syncUnread(state) {
  const dot = tabbar.querySelector('#mcc-msg-dot');
  if (!dot) return;
  const n = state.unread || 0;
  dot.hidden = n <= 0;
  dot.textContent = n > 99 ? '99+' : String(n);
}
store.subscribe(syncUnread);
syncUnread(store.get());

/* ============================================================
   页面转场（180ms 淡入 + 8px 上移，reduced-motion 由令牌归零）
   ============================================================ */

function playEnter() {
  view.classList.remove('mcc-view-enter');
  void view.offsetWidth;
  view.classList.add('mcc-view-enter');
}

/* ============================================================
   A6 占位页：动态 import 失败（文件尚未合并）时兜底，绝不白屏
   ============================================================ */

function a6PlaceholderPage(title, { rootTab = false } = {}) {
  return {
    render({ el }) {
      el.innerHTML = `
        ${
          rootTab
            ? `<header class="mcc-topbar"><div class="mcc-topbar__inner">
                <div class="mcc-topbar__side"></div>
                <div class="mcc-topbar__titles"><h1 class="mcc-topbar__title">${esc(title)}</h1></div>
                <div class="mcc-topbar__side mcc-topbar__side--right"></div>
              </div></header>`
            : topBar({ title, fallback: '/' })
        }
        <div class="mcc-container">
          ${emptyState({
            emoji: '🌱',
            title: `「${title}」将由交换闭环包交付`,
            desc: '该页面属于 A6 实施范围；当前 A5 已注册路由并打通跳转，A6 合并后自动替换为正式页面。',
            actionText: '回广场逛逛',
            actionHref: '#/',
          })}
        </div>`;
    },
  };
}

/* 懒加载 A6 页面模块；任何加载/解析失败都回退占位 */
function lazyA6(file, title, rootTab = false) {
  return async () => {
    try {
      const mod = await import(`./pages/${file}`);
      return mod.default || mod;
    } catch (err) {
      console.warn(`[mcc] A6 页面 ${file} 尚未就绪，使用占位页`, err);
      return a6PlaceholderPage(title, { rootTab });
    }
  };
}

/* ============================================================
   Welcome / 演示登录（内联页面，OWNER 为 app.js）
   ============================================================ */

const WELCOME_FEATURES = [
  { iconName: 'shield', title: '同校认证', desc: '校园邮箱 + 学生证' },
  { iconName: 'swap', title: '低压力交换', desc: '不以价格衡量物品' },
  { iconName: 'leaf', title: '有情绪回报', desc: '故事与感谢卡留存' },
];

const welcomePage = {
  async render({ el }) {
    el.innerHTML = `
      <section class="mcc-welcome">
        <div class="mcc-welcome__hero">
          <span class="mcc-welcome__logo">MCC</span>
          <h1 class="mcc-welcome__title">MyCampusCircle</h1>
          <p class="mcc-welcome__slogan">让一件闲置，完成一次<br/>有情绪回报的同校交换</p>
          <ul class="mcc-welcome__features">
            ${WELCOME_FEATURES.map(
              (f) => `
              <li class="mcc-welcome__feature">
                <span class="mcc-welcome__feature-ico">${icon(f.iconName, 20)}</span>
                <strong>${esc(f.title)}</strong>
                <span>${esc(f.desc)}</span>
              </li>`
            ).join('')}
          </ul>
        </div>

        <div class="mcc-welcome__card">
          <div class="mcc-welcome__card-head">
            <strong>选择演示账号进入</strong>
            <span class="mcc-welcome__mode" id="welcome-mode">${api.mockEnabled() ? 'Mock 数据' : '演示环境'}</span>
          </div>
          <div class="mcc-welcome__accounts" id="welcome-accounts">
            ${Array.from({ length: 3 })
              .map(
                () => `<div class="mcc-welcome__account mcc-welcome__account--skeleton">
                  <span class="mcc-skeleton mcc-skeleton--avatar"></span>
                  <span class="mcc-grow">
                    <span class="mcc-skeleton mcc-skeleton--line"></span>
                    <span class="mcc-skeleton mcc-skeleton--line short"></span>
                  </span>
                </div>`
              )
              .join('')}
          </div>
          <button type="button" class="mcc-btn mcc-btn--primary mcc-btn--block" id="welcome-quick">
            ${icon('sparkles', 17)}以「林小满 · 已认证」快速进入
          </button>
          <label class="mcc-switch-row mcc-welcome__mock-row">
            <span class="mcc-switch-row__text">
              <span class="mcc-switch-row__title">前端 Mock 数据</span>
              <span class="mcc-switch-row__desc">后端接口未合并时，使用 fixtures 完整浏览</span>
            </span>
            <span class="mcc-switch">
              <input type="checkbox" id="welcome-mock" ${api.mockEnabled() ? 'checked' : ''} aria-label="切换 Mock 数据" />
              <span class="mcc-switch__track"><span class="mcc-switch__thumb"></span></span>
            </span>
          </label>
        </div>
        <p class="mcc-welcome__foot">继续即表示同意在演示环境中使用虚拟数据 · 不会出现真实姓名与学号</p>
      </section>`;

    const accountsEl = el.querySelector('#welcome-accounts');
    const quickBtn = el.querySelector('#welcome-quick');

    const enterAs = async (userId, trigger) => {
      if (trigger) {
        trigger.disabled = true;
        trigger.classList.add('is-loading');
      }
      try {
        const res = await api.post('/api/v1/auth/login', { userId });
        if (res && res.token) api.setToken(res.token);
        const meta = await api.get('/api/v1/meta');
        store.set({ meta, me: meta.me, unread: meta.unread || 0, booted: true });
        location.hash = '#/';
      } catch (err) {
        toast((err && err.message) || '登录失败，请确认服务已启动', 'error');
        if (trigger) {
          trigger.disabled = false;
          trigger.classList.remove('is-loading');
        }
      }
    };

    quickBtn.addEventListener('click', () => enterAs('u1', quickBtn));

    el.querySelector('#welcome-mock').addEventListener('change', (e) => {
      api.setMock(e.target.checked);
      toast(e.target.checked ? '已开启 Mock，正在刷新' : '已关闭 Mock，正在刷新');
      setTimeout(() => location.reload(), 500);
    });

    try {
      const data = await api.get('/api/v1/auth/demo-accounts');
      const accounts = (data && data.accounts) || [];
      if (!accounts.length) throw new Error('empty');
      accountsEl.innerHTML = accounts
        .map(
          (a) => `
          <button type="button" class="mcc-welcome__account" data-uid="${esc(a.id)}">
            ${avatar(a, 44)}
            <span class="mcc-grow mcc-welcome__account-text">
              <span class="mcc-welcome__aname">
                <span class="mcc-ellipsis">${esc(a.nickname || '同学')}</span>
                ${verifyBadge(a)}
              </span>
              <span class="mcc-welcome__ameta mcc-ellipsis">
                ${esc(a.college || '')}${a.grade ? ` · ${esc(a.grade)}` : ''} · ${esc(a.campus || '')}
              </span>
            </span>
            <span class="mcc-welcome__account-go">${icon('arrow', 18)}</span>
          </button>`
        )
        .join('');
      accountsEl.querySelectorAll('[data-uid]').forEach((btn) => {
        btn.addEventListener('click', () => enterAs(btn.dataset.uid, btn));
      });
    } catch (err) {
      accountsEl.innerHTML = `<div class="mcc-welcome__accounts-error">
        <p>演示账号加载失败</p>
        <span>请确认 <code>npm start</code> 已在 3000 端口运行，或开启下方 Mock 开关。</span>
      </div>`;
    }
  },
};

/* ============================================================
   路由注册表（A5 九个路由 + A6 九个路由）
   ============================================================ */

const routes = [
  { path: '/welcome', page: async () => welcomePage },
  { path: '/', page: () => import('./pages/home.js') },
  { path: '/explore', page: () => import('./pages/explore.js') },
  { path: '/item/:id', page: () => import('./pages/item.js') },
  { path: '/publish', page: () => import('./pages/publish.js') },
  { path: '/me', page: () => import('./pages/me.js') },
  { path: '/me/items', page: () => import('./pages/me.js') },
  { path: '/verify', page: () => import('./pages/verify.js') },
  { path: '/notifications', page: () => import('./pages/notifications.js') },

  // ---- A6 交换闭环（文件合并后自动启用；缺失时占位） ----
  { path: '/messages', page: lazyA6('messages.js', '消息', true) },
  { path: '/chat/:id', page: lazyA6('chat.js', '聊天') },
  { path: '/exchange/:id', page: lazyA6('exchange.js', '交换单') },
  { path: '/thanks/:id', page: lazyA6('thanks.js', '感谢卡') },
  { path: '/friends', page: lazyA6('friends.js', '好友') },
  { path: '/memories', page: lazyA6('memories.js', '纪念册') },
  { path: '/surprise', page: lazyA6('surprise.js', '惊喜换') },
  { path: '/settings', page: lazyA6('settings.js', '设置') },
  { path: '/u/:id', page: lazyA6('profile.js', '同学主页') },
];

let routerApi = null;

function startRouter() {
  routerApi = createRouter({
    routes,
    view,
    fallback: async ({ view: el }) => {
      el.classList.add('mcc-view--plain');
      el.innerHTML = `
        ${topBar({ title: '页面不存在', fallback: '/' })}
        <div class="mcc-container">
          ${emptyState({
            emoji: '🧭',
            title: '没有找到这个页面',
            desc: '链接可能已失效，或对应模块尚未合并。',
            actionText: '回广场首页',
            actionHref: '#/',
          })}
        </div>`;
    },
    onChange: ({ path }) => {
      syncChrome(path);
      playEnter();
    },
  });
}

/* ============================================================
   全局事件委托：data-back 返回 / data-retry 重新渲染当前路由
   ============================================================ */

document.addEventListener('click', (event) => {
  const backBtn = event.target.closest('[data-back]');
  if (backBtn) {
    event.preventDefault();
    goBack(backBtn.dataset.fallback || '/');
    return;
  }
  const retryBtn = event.target.closest('[data-retry]');
  if (retryBtn && routerApi && !retryBtn.disabled) {
    routerApi.render();
  }
});

/* ============================================================
   启动：有 token 先拉 /meta；无 token 或 me=null 进 welcome
   ============================================================ */

function showBootSplash(text) {
  view.innerHTML = `<div class="mcc-boot mcc-boot--splash">
    <div class="mcc-boot__brand">
      <span class="mcc-boot__logo">MCC</span>
      <span class="mcc-faint" style="letter-spacing:.08em;font-size:12px">CAMPUS CIRCLE</span>
    </div>
    <h1>MyCampusCircle</h1>
    <p class="mcc-muted">${esc(text || '正在打开校园广场…')}</p>
    <div class="mcc-boot__spinner" aria-hidden="true"></div>
  </div>`;
}

async function bootstrap() {
  showBootSplash();
  const hashPath = location.hash.replace(/^#/, '').split('?')[0] || '/';

  if (api.token) {
    try {
      const meta = await api.get('/api/v1/meta');
      if (meta && meta.me) {
        store.set({ meta, me: meta.me, unread: meta.unread || 0, booted: true });
      } else {
        // 会话无效（后端返回 me:null）→ 清 token，回登录页
        api.setToken('');
        store.set({ me: null, unread: 0, booted: false });
        if (hashPath !== '/welcome') location.hash = '#/welcome';
      }
    } catch (err) {
      // 网络/服务未启动：保留 token，交给页面内错误态与重试
      console.warn('[mcc] bootstrap meta failed', err);
    }
  } else if (hashPath !== '/welcome') {
    location.hash = '#/welcome';
  }

  startRouter();
}

bootstrap();

/* ============================================================
   Service Worker：https 或本地 localhost 均注册
   ============================================================ */

if ('serviceWorker' in navigator) {
  const host = location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (location.protocol === 'https:' || isLocal) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('[mcc] sw register failed', err);
      });
    });
  }
}
