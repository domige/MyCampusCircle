/* ============================================================
 * MyCampusCircle · A7 管理后台前端
 * 登录门 + 侧边导航 + 概览 / 认证 / 内容 / 举报 / 异常 五模块。
 * 纯原生 JS，零依赖；token 存 localStorage(mcc.adminToken)，请求带 x-mcc-admin。
 * ============================================================ */
(function () {
  'use strict';

  var TOKEN_KEY = 'mcc.adminToken';

  var state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    admin: null,
    view: 'overview',
    keyword: '',
    tabs: {
      verifications: 'pending',
      items: 'pending',
      reports: 'open',
      exchanges: 'abnormal',
    },
    rows: {}, // 当前视图已加载行，供搜索过滤
  };

  var $ = function (sel, root) {
    return (root || document).querySelector(sel);
  };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return esc(iso);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function initialOf(name) {
    return String(name || '?').slice(0, 1);
  }

  // ---------------------------------------------------------- API
  // 纯静态演示（GitHub Pages）：?mock=1 / localStorage.mcc.mock=1，或托管在 *.github.io 时，
  // 直接读取 fixtures/admin-*.json；写操作返回成功但不落库，不影响真实后端模式。
  function mockAdminEnabled() {
    try {
      var p = new URLSearchParams(location.search);
      if (p.get('mock') === '1') localStorage.setItem('mcc.mock', '1');
      if (p.get('mock') === '0') localStorage.setItem('mcc.mock', '0');
      var s = localStorage.getItem('mcc.mock');
      if (s === '1') return true;
      if (s === '0') return false;
      return /(^|\.)github\.io$/.test(location.hostname);
    } catch (e) {
      return false;
    }
  }

  function adminFixture(name) {
    return fetch('fixtures/' + name + '.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('缺少演示数据 fixtures/' + name + '.json');
        return r.json();
      })
      .then(function (j) { return j.data; });
  }

  var ADMIN_FIXTURE_FILES = {
    verifications: 'admin-verifications',
    items: 'admin-items',
    reports: 'admin-reports',
    exchanges: 'admin-exchanges',
  };

  function mockAdmin(method, path, body) {
    if (method === 'POST' && path === '/admin/login') {
      return Promise.resolve({ token: 'mock-admin', admin: { name: '演示管理员' } });
    }
    if (method === 'GET' && path.indexOf('/admin/overview') === 0) {
      return adminFixture('admin-overview');
    }
    var listMatch = method === 'GET' && /^\/admin\/(verifications|items|reports|exchanges)/.exec(path);
    if (listMatch) {
      var key = listMatch[1];
      var qs = new URLSearchParams((path.split('?')[1] || ''));
      var tab = qs.get('status') || qs.get('review') || '';
      return adminFixture(ADMIN_FIXTURE_FILES[key]).then(function (d) {
        var list = (d && d.list) || [];
        if (tab && tab !== 'all') {
          list = list.filter(function (row) {
            if (key === 'verifications') return (row.verification || {}).status === tab;
            if (key === 'items') return row.review === tab;
            return row.status === tab;
          });
        }
        return { list: list };
      });
    }
    if (method === 'POST' && /^\/admin\/(verifications|items|reports|exchanges)\//.test(path)) {
      return Promise.resolve({ ok: true, review: body && body.action ? body.action : 'approved' });
    }
    if (method === 'POST' && path === '/admin/reseed') return Promise.resolve({ ok: true });
    return Promise.resolve({ ok: true, mock: true });
  }

  function api(method, path, body, opts) {
    opts = opts || {};
    if (mockAdminEnabled()) return mockAdmin(method, path, body);
    var headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['x-mcc-admin'] = state.token;
    return fetch('/api/v1' + path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (json) {
        if (!res.ok || !json || json.ok === false) {
          var msg = (json && json.error && json.error.message) || ('请求失败（' + res.status + '）');
          var err = new Error(msg);
          err.status = res.status;
          err.code = json && json.error && json.error.code;
          if (res.status === 401 && !opts.allow401) forceLogout(msg);
          throw err;
        }
        return json.data;
      });
    });
  }

  // ---------------------------------------------------------- Toast
  function toast(message, type) {
    var root = $('#adm-toast-root');
    var el = document.createElement('div');
    el.className = 'adm-toast' + (type ? ' adm-toast--' + type : '');
    el.textContent = message;
    root.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .2s';
      el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 220);
    }, 2600);
  }

  // ---------------------------------------------------------- Modal
  function closeModal() {
    var root = $('#adm-modal-root');
    root.innerHTML = '';
  }

  function openModal(html, opts) {
    opts = opts || {};
    var root = $('#adm-modal-root');
    root.innerHTML =
      '<div class="adm-modal-mask"><div class="adm-modal' +
      (opts.wide ? ' adm-modal--wide' : '') +
      '" role="dialog" aria-modal="true">' + html + '</div></div>';
    var mask = $('.adm-modal-mask', root);
    mask.addEventListener('click', function (e) {
      if (e.target === mask && opts.dismissOnMask !== false) closeModal();
    });
    var closeBtn = $('.adm-modal__close', root);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    return $('.adm-modal', root);
  }

  // 二次确认，返回 Promise<boolean>
  function confirmDialog(opt) {
    return new Promise(function (resolve) {
      var modal = openModal(
        '<div class="adm-modal__head"><h3 class="adm-modal__title">' + esc(opt.title) +
        '</h3><button class="adm-modal__close" type="button">×</button></div>' +
        '<div class="adm-modal__body"><p class="adm-modal__desc">' + esc(opt.message || '') + '</p></div>' +
        '<div class="adm-modal__foot">' +
        '<button class="adm-btn adm-btn--default" data-act="cancel">取消</button>' +
        '<button class="adm-btn ' + (opt.danger ? 'adm-btn--danger' : 'adm-btn--primary') +
        '" data-act="ok">' + esc(opt.confirmText || '确认') + '</button></div>'
      );
      $('[data-act=cancel]', modal).onclick = function () { closeModal(); resolve(false); };
      $('[data-act=ok]', modal).onclick = function () { closeModal(); resolve(true); };
    });
  }

  // 表单弹窗：fields=[{name,label,type:'textarea'|'text'|'select',required,placeholder,options,hint}]
  function formDialog(opt) {
    return new Promise(function (resolve) {
      var fieldsHtml = (opt.fields || []).map(function (f) {
        var inner;
        if (f.type === 'textarea') {
          inner = '<textarea class="adm-textarea" name="' + f.name + '" placeholder="' +
            esc(f.placeholder || '') + '"' + (f.required ? ' required' : '') + '></textarea>';
        } else if (f.type === 'select') {
          inner = '<select class="adm-select" name="' + f.name + '">' +
            (f.options || []).map(function (o) {
              return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
            }).join('') + '</select>';
        } else {
          inner = '<input class="adm-input" type="' + (f.type || 'text') + '" name="' + f.name +
            '" placeholder="' + esc(f.placeholder || '') + '"' + (f.required ? ' required' : '') +
            (f.value ? ' value="' + esc(f.value) + '"' : '') + ' />';
        }
        return '<label class="adm-field"><span class="adm-field__label">' + esc(f.label) +
          (f.required ? ' *' : '') + '</span>' + inner +
          (f.hint ? '<small class="mcc-faint">' + esc(f.hint) + '</small>' : '') + '</label>';
      }).join('');

      var modal = openModal(
        '<div class="adm-modal__head"><h3 class="adm-modal__title">' + esc(opt.title) +
        '</h3><button class="adm-modal__close" type="button">×</button></div>' +
        '<form id="adm-form"><div class="adm-modal__body">' +
        (opt.description ? '<p class="adm-modal__desc" style="margin-bottom:14px">' + esc(opt.description) + '</p>' : '') +
        fieldsHtml +
        '<div id="adm-form-error" class="adm-alert adm-alert--error" hidden></div>' +
        '</div><div class="adm-modal__foot">' +
        '<button type="button" class="adm-btn adm-btn--default" data-act="cancel">取消</button>' +
        '<button type="submit" class="adm-btn ' + (opt.danger ? 'adm-btn--danger' : 'adm-btn--primary') + '">' +
        esc(opt.submitText || '提交') + '</button></div></form>'
      );
      var form = $('#adm-form', modal);
      $('[data-act=cancel]', modal).onclick = function () { closeModal(); resolve(null); };
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var values = {};
        var missing = null;
        (opt.fields || []).forEach(function (f) {
          var node = form.elements[f.name];
          var val = node ? node.value : '';
          if (f.type === 'select') values[f.name] = val;
          else values[f.name] = String(val || '').trim();
          if (f.required && !values[f.name]) missing = f.label;
        });
        var errBox = $('#adm-form-error', modal);
        if (missing) {
          errBox.textContent = '请填写：' + missing;
          errBox.hidden = false;
          return;
        }
        resolve(values);
        closeModal();
      });
      var first = form.elements[(opt.fields && opt.fields[0] && opt.fields[0].name)];
      if (first && first.focus) setTimeout(function () { first.focus(); }, 60);
    });
  }

  // ---------------------------------------------------------- 骨架/空态
  function skeletonRows(n) {
    var html = '<div class="adm-table-wrap"><table class="adm-table"><tbody>';
    for (var i = 0; i < n; i += 1) {
      html += '<tr><td colspan="8"><div class="adm-skeleton-row"><div class="adm-skeleton" style="width:34px;height:34px;border-radius:50%"></div>' +
        '<div style="flex:1"><div class="adm-skeleton" style="width:40%;margin-bottom:8px"></div>' +
        '<div class="adm-skeleton" style="width:22%;height:11px"></div></div></div></td></tr>';
    }
    return html + '</tbody></table></div>';
  }

  function emptyState(text, icon) {
    return '<div class="adm-state"><span class="adm-state__icon">' + (icon || '📭') + '</span>' +
      esc(text || '暂无数据') + '</div>';
  }

  function errorState(message) {
    return '<div class="adm-state adm-state--error"><span class="adm-state__icon">⚠️</span>' +
      esc(message || '加载失败') +
      '<div style="margin-top:12px"><button class="adm-btn adm-btn--default adm-btn--sm" onclick="window.__admRetry && window.__admRetry()">重试</button></div></div>';
  }

  // ---------------------------------------------------------- 认证状态/标签
  var VERIF_TAG = {
    pending: ['待审核', 'adm-tag--pending'],
    verified: ['已认证', 'adm-tag--verified'],
    rejected: ['已驳回', 'adm-tag--rejected'],
    none: ['未提交', 'adm-tag--soft'],
  };
  var REVIEW_TAG = {
    pending: ['待审核', 'adm-tag--pending'],
    approved: ['已通过', 'adm-tag--approved'],
    hidden: ['已下架', 'adm-tag--hidden'],
  };
  var ITEM_STATUS_TAG = {
    available: ['可交换', 'adm-tag--available'],
    reserved: ['交换中', 'adm-tag--reserved'],
    exchanged: ['已交换', 'adm-tag--exchanged'],
  };
  var EX_STATUS_TAG = {
    requested: ['已发起', 'adm-tag--requested'],
    agreed: ['已同意', 'adm-tag--agreed'],
    confirmed: ['已确认', 'adm-tag--confirmed'],
    completed: ['已完成', 'adm-tag--completed'],
    cancelled: ['已取消', 'adm-tag--cancelled'],
    abnormal: ['异常', 'adm-tag--abnormal'],
  };
  var REPORT_STATUS_TAG = {
    open: ['待处理', 'adm-tag--open'],
    resolved: ['已处理', 'adm-tag--resolved'],
  };

  function tag(map, key) {
    var t = map[key] || [key || '—', 'adm-tag--soft'];
    return '<span class="adm-tag ' + t[1] + '">' + esc(t[0]) + '</span>';
  }

  function avatarHtml(avatar, bg, sizeCls) {
    return '<span class="adm-avatar' + (sizeCls ? ' ' + sizeCls : '') +
      '" style="background:' + esc(bg || 'var(--mcc-brand-soft)') + '">' + esc(avatar || '🙂') + '</span>';
  }

  // ---------------------------------------------------------- 登录 / 会话
  function showLogin(message) {
    state.token = '';
    state.admin = null;
    localStorage.removeItem(TOKEN_KEY);
    $('#adm-app').hidden = true;
    $('#adm-login').hidden = false;
    var err = $('#login-error');
    if (message) {
      err.textContent = message;
      err.hidden = false;
    } else {
      err.hidden = true;
    }
    setTimeout(function () { $('#login-password').focus(); }, 50);
  }

  function showApp() {
    $('#adm-login').hidden = true;
    $('#adm-app').hidden = false;
    var name = state.admin && state.admin.name ? state.admin.name : '南山大学 · 试点管理员';
    $('#side-admin-name').textContent = name;
    switchView(state.view || 'overview');
  }

  function forceLogout(message) {
    showLogin(message || '登录已失效，请重新登录');
  }

  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pwd = $('#login-password').value;
    var btn = $('#login-submit');
    var err = $('#login-error');
    err.hidden = true;
    if (!pwd) {
      err.textContent = '请输入管理口令';
      err.hidden = false;
      return;
    }
    btn.disabled = true;
    btn.textContent = '登录中…';
    api('POST', '/admin/login', { password: pwd }, { allow401: true })
      .then(function (data) {
        state.token = data.token;
        state.admin = data.admin || {};
        localStorage.setItem(TOKEN_KEY, data.token);
        $('#login-password').value = '';
        showApp();
        refreshBadges();
        toast('欢迎回来，' + (state.admin.name || '管理员'), 'success');
      })
      .catch(function (e) {
        err.textContent = (e && e.message) || '登录失败';
        err.hidden = false;
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = '进入后台';
      });
  });

  $('#btn-logout').addEventListener('click', function () {
    localStorage.removeItem(TOKEN_KEY);
    showLogin('已退出登录');
  });

  $('#btn-reseed-side').addEventListener('click', function () {
    confirmDialog({
      title: '重置演示数据',
      message: '将清空全部审核操作与新产生的数据，恢复到初始种子状态（包括当前登录 token 失效，需要重新登录）。确定继续？',
      confirmText: '确认重置',
      danger: true,
    }).then(function (ok) {
      if (!ok) return;
      api('POST', '/admin/reseed', {}).then(function () {
        toast('演示数据已重置，请重新登录', 'success');
        showLogin('数据已重置为种子状态，请重新登录');
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  });

  $('#btn-refresh').addEventListener('click', function () {
    loadCurrentView(true);
    refreshBadges();
  });

  $('#global-search').addEventListener('input', function (e) {
    state.keyword = e.target.value.trim().toLowerCase();
    repaintCurrentRows();
  });

  // ---------------------------------------------------------- 导航
  var VIEW_META = {
    overview: ['运营概览', '北极星指标 · 趋势 · 漏斗 · 转化率'],
    verifications: ['认证审核', '学生实名认证队列'],
    items: ['内容审核', '闲置与心愿的上架审核'],
    reports: ['举报处理', '用户举报与处置记录'],
    exchanges: ['交换异常', '异常交换单查询与介入处置'],
  };

  $$('#side-nav .adm-nav__item').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchView(btn.getAttribute('data-view'));
    });
  });

  function switchView(name) {
    state.view = name;
    state.keyword = '';
    $('#global-search').value = '';
    $$('#side-nav .adm-nav__item').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-view') === name);
    });
    var meta = VIEW_META[name];
    $('#view-title').textContent = meta[0];
    $('#view-sub').textContent = meta[1];
    var searchWrap = document.querySelector('.adm-search');
    if (searchWrap) searchWrap.style.display = name === 'overview' ? 'none' : '';
    loadCurrentView();
  }

  function loadCurrentView(force) {
    var root = $('#view-root');
    if (state.view === 'overview') return renderOverview(root);
    if (state.view === 'verifications') return renderVerifications(root, force);
    if (state.view === 'items') return renderItems(root, force);
    if (state.view === 'reports') return renderReports(root, force);
    if (state.view === 'exchanges') return renderExchanges(root, force);
    return Promise.resolve();
  }

  function repaintCurrentRows() {
    var fn = rowPainters[state.view];
    if (fn) fn();
  }
  var rowPainters = {};

  function filteredRows(rows, keysFn) {
    if (!state.keyword) return rows;
    return rows.filter(function (r) {
      var hay = keysFn(r).join(' ').toLowerCase();
      return hay.indexOf(state.keyword) !== -1;
    });
  }

  // ---------------------------------------------------------- 侧边栏待办角标
  function refreshBadges() {
    return api('GET', '/admin/overview').then(function (d) {
      setBadge('verifications', d.queue.verifications);
      setBadge('items', d.queue.items);
      setBadge('reports', d.queue.reports);
      setBadge('exchanges', d.queue.abnormal);
    }).catch(function () { /* 401 已统一处理 */ });
  }

  function setBadge(name, n) {
    var el = $('[data-badge="' + name + '"]');
    if (!el) return;
    if (n > 0) {
      el.textContent = n > 99 ? '99+' : String(n);
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  }

  // ========================================================== 概览
  function renderOverview(root) {
    root.innerHTML = '<div class="adm-loading-mask"><span class="adm-spinner"></span>正在汇总运营指标…</div>';
    return api('GET', '/admin/overview').then(function (d) {
      window.__admRetry = function () { renderOverview(root); };
      root.innerHTML = overviewHtml(d);
      // 待办卡跳转
      $$('[data-goto]', root).forEach(function (el) {
        el.addEventListener('click', function () { switchView(el.getAttribute('data-goto')); });
      });
    }).catch(function (err) {
      root.innerHTML = errorState(err.message);
    });
  }

  function overviewHtml(d) {
    var q = d.queue;
    function statCard(key, label, value, cls, foot) {
      return '<button type="button" class="adm-stat ' + (cls || '') + (value === 0 ? ' is-zero' : '') +
        '" data-goto="' + key + '"><span class="adm-stat__label">' + label + '</span>' +
        '<span class="adm-stat__value adm-num">' + value + '</span>' +
        '<span class="adm-stat__foot">' + foot + '</span></button>';
    }

    var chartMax = Math.max.apply(null, d.series.map(function (s) { return s.value; }).concat([1]));
    var chart = d.series.map(function (s) {
      var pct = Math.max(4, Math.round((s.value / chartMax) * 100));
      return '<div class="adm-chart__col ' + (s.value === 0 ? 'is-zero' : '') + (s.value === chartMax && chartMax > 1 ? ' is-hot' : '') +
        '" title="' + esc(s.label) + '：' + s.value + ' 单">' +
        '<span class="adm-chart__val">' + (s.value || '') + '</span>' +
        '<span class="adm-chart__bar" style="height:' + pct + '%"></span>' +
        '<span class="adm-chart__label">' + esc(s.label) + '</span></div>';
    }).join('');

    var fMax = Math.max.apply(null, d.funnel.map(function (f) { return f.value; }).concat([1]));
    var funnel = d.funnel.map(function (f) {
      var pct = Math.round((f.value / fMax) * 100);
      return '<div class="adm-funnel__row"><span class="adm-funnel__label" title="' + esc(f.label) + '">' +
        esc(f.label) + '</span><span class="adm-funnel__track"><span class="adm-funnel__fill" style="width:' +
        pct + '%"></span></span><span class="adm-funnel__value">' + f.value + '</span></div>';
    }).join('');

    var rates = d.rates.map(function (r) {
      return '<div class="adm-rate"><div class="adm-rate__top"><span class="adm-rate__label">' +
        esc(r.label) + '</span><span class="adm-rate__value">' + r.value + '%</span></div>' +
        '<div class="adm-rate__track"><div class="adm-rate__fill" style="width:' + r.value + '%"></div></div>' +
        '<div class="adm-rate__hint">' + esc(r.hint || '') + '</div></div>';
    }).join('');

    var t = d.totals;
    var totalStrip = [
      ['用户', t.users], ['已认证', t.verifiedUsers], ['闲置物品', t.items],
      ['心愿', t.wishes], ['故事', t.stories], ['会话', t.conversations],
      ['交换单', t.exchanges], ['已完成', t.completed], ['举报', t.reports],
    ].map(function (x) {
      return '<div class="adm-total"><b>' + x[1] + '</b><span>' + x[0] + '</span></div>';
    }).join('');

    var verifMini = d.pending.verifications.length
      ? d.pending.verifications.map(function (u) {
          return '<div class="adm-mini-row"><span class="adm-avatar" style="width:30px;height:30px;font-size:14px;background:var(--mcc-brand-soft)">' +
            esc(u.avatar || '🙂') + '</span><span class="adm-grow"><b>' + esc(u.nickname) + '</b>' +
            ' <small class="mcc-faint">' + esc([u.college, u.grade, u.campus].filter(Boolean).join(' · ')) +
            '</small></span><small class="mcc-faint">' + fmtTime(u.submittedAt) + '</small></div>';
        }).join('')
      : emptyState('没有待认证用户', '✅');

    var itemMini = d.pending.items.length
      ? d.pending.items.map(function (i) {
          return '<div class="adm-mini-row"><span class="adm-grow adm-cell-main">' + esc(i.title) +
            '<div class="adm-cell-sub">' + esc(i.owner) + ' · ' + esc(i.category) + '</div></span>' +
            '<small class="mcc-faint">' + fmtTime(i.createdAt) + '</small></div>';
        }).join('')
      : emptyState('没有待审内容', '✅');

    return '' +
      '<div class="adm-stat-grid">' +
        statCard('verifications', '待认证', q.verifications, q.verifications ? 'adm-stat--warn' : '', '点击进入认证审核') +
        statCard('items', '待审内容', q.items, q.items ? 'adm-stat--warn' : '', '点击进入内容审核') +
        statCard('reports', '待处理举报', q.reports, q.reports ? 'adm-stat--danger' : '', '点击进入举报处理') +
        statCard('exchanges', '异常交换', q.abnormal, q.abnormal ? 'adm-stat--brand' : '', '点击进入异常处置') +
      '</div>' +

      '<div class="adm-overview-grid">' +
        '<div class="adm-card">' +
          '<div class="adm-north">' +
            '<span class="adm-north__label">' + esc(d.northStar.label) + '</span>' +
            '<span class="adm-north__value">' + d.northStar.value + '</span>' +
            '<span class="adm-north__desc">' + esc(d.northStar.desc) + '</span>' +
            '<div class="adm-totals">' + totalStrip + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="adm-card">' +
          '<div class="adm-card__head"><div><div class="adm-card__title">近 7 天完成交换</div>' +
          '<div class="adm-card__sub">按完成时间（completedAt）分天统计</div></div></div>' +
          '<div class="adm-chart">' + chart + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="adm-overview-grid" style="margin-top:18px">' +
        '<div class="adm-card">' +
          '<div class="adm-card__head"><div class="adm-card__title">转化漏斗</div></div>' +
          '<div class="adm-funnel">' + funnel + '</div>' +
        '</div>' +
        '<div class="adm-card">' +
          '<div class="adm-card__head"><div><div class="adm-card__title">八项转化率</div>' +
          '<div class="adm-card__sub">口径与 AGENT_TASK §4 一致，0–100 取整</div></div></div>' +
          '<div class="adm-rate-grid">' + rates + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="adm-overview-grid" style="margin-top:18px">' +
        '<div class="adm-card"><div class="adm-card__head"><div class="adm-card__title">最新待认证</div>' +
        '<button class="adm-btn adm-btn--default adm-btn--sm" data-goto="verifications">全部</button></div>' +
        '<div class="adm-mini-list">' + verifMini + '</div></div>' +
        '<div class="adm-card"><div class="adm-card__head"><div class="adm-card__title">最新待审内容</div>' +
        '<button class="adm-btn adm-btn--default adm-btn--sm" data-goto="items">全部</button></div>' +
        '<div class="adm-mini-list">' + itemMini + '</div></div>' +
      '</div>';
  }

  // ========================================================== 认证审核
  function tabsHtml(viewName, current, tabsDef) {
    return '<div class="adm-tabs" data-tabs="' + viewName + '">' +
      tabsDef.map(function (t) {
        return '<button type="button" class="adm-tab ' + (current === t.key ? 'is-active' : '') +
          '" data-tab="' + t.key + '">' + esc(t.label) +
          (t.count != null ? '<span class="adm-tab__n">' + t.count + '</span>' : '') + '</button>';
      }).join('') + '</div>';
  }

  function bindTabs(viewName, onPick) {
    $$('[data-tabs="' + viewName + '"] .adm-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-tab');
        state.tabs[viewName] = key;
        onPick(key);
      });
    });
  }

  function renderVerifications(root, force) {
    var tab = state.tabs.verifications;
    root.innerHTML = '<div id="adm-verify-tabs">' + tabsHtml('verifications', tab, [
      { key: 'pending', label: '待审核' }, { key: 'verified', label: '已通过' },
      { key: 'rejected', label: '已驳回' }, { key: 'all', label: '全部' },
    ]) + '</div><div id="adm-verify-body">' + skeletonRows(3) + '</div>';
    bindTabs('verifications', function () { renderVerifications(root); });

    return api('GET', '/admin/verifications?status=' + encodeURIComponent(tab))
      .then(function (d) {
        state.rows.verifications = d.list;
        window.__admRetry = function () { renderVerifications(root, true); };
        rowPainters.verifications = function () { paintVerificationsBody(); };
        paintVerificationsBody();
      })
      .catch(function (err) {
        $('#adm-verify-body', root).innerHTML = errorState(err.message);
      });
  }

  function paintVerificationsBody() {
    var root = $('#view-root');
    var body = $('#adm-verify-body', root);
    if (!body) return;
    var rows = filteredRows(state.rows.verifications || [], function (u) {
      return [u.nickname, u.realName, u.studentNo, u.college, u.grade, u.campus,
        u.verification && u.verification.material, u.verification && u.verification.email];
    });
    if (!rows.length) {
      body.innerHTML = emptyState(state.keyword ? '没有匹配的用户' : '该状态下暂无认证记录', '🪪');
      return;
    }
    body.innerHTML = '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
      '<th>用户</th><th>真名 / 学号</th><th>学院 / 年级 / 校区</th><th>认证材料</th><th>提交时间</th><th>状态</th><th style="min-width:170px">操作</th>' +
      '</tr></thead><tbody>' + rows.map(verificationRowHtml).join('') + '</tbody></table></div>';
    $$('[data-verify-approve]', body).forEach(function (b) {
      b.addEventListener('click', function () { verifyApprove(b.getAttribute('data-verify-approve')); });
    });
    $$('[data-verify-reject]', body).forEach(function (b) {
      b.addEventListener('click', function () { verifyReject(b.getAttribute('data-verify-reject')); });
    });
  }

  function verificationRowHtml(u) {
    var v = u.verification || {};
    var pending = v.status === 'pending';
    var actions = pending
      ? '<div class="adm-cell-actions"><button class="adm-btn adm-btn--success adm-btn--sm" data-verify-approve="' +
        esc(u.userId) + '">通过</button><button class="adm-btn adm-btn--danger-ghost adm-btn--sm" data-verify-reject="' +
        esc(u.userId) + '">驳回</button></div>'
      : '<small class="mcc-faint">已审核</small>';
    return '<tr class="' + (pending ? 'is-flagged' : '') + '">' +
      '<td><div class="adm-user-cell">' + avatarHtml(u.avatar, u.avatarBg) +
        '<div><div class="adm-cell-main">' + esc(u.nickname) + '</div>' +
        '<div class="adm-cell-sub">' + esc(u.userId) + ' · ' + esc(u.school || '') + '</div></div></div></td>' +
      '<td><div class="adm-cell-main">' + esc(u.realName || '—') + '</div>' +
        '<div class="adm-cell-sub adm-num">' + esc(u.studentNo || '—') + '</div></td>' +
      '<td><div class="adm-cell-main">' + esc(u.college || '—') + ' · ' + esc(u.grade || '') + '</div>' +
        '<div class="adm-cell-sub">' + esc(u.campus || '') + '</div></td>' +
      '<td><span class="adm-material">📄 ' + esc(v.material || '—') + '</span>' +
        '<div class="adm-cell-sub" style="margin-top:4px">' + esc(v.email || '') + '</div></td>' +
      '<td class="adm-num">' + fmtTime(v.submittedAt) + '</td>' +
      '<td>' + tag(VERIF_TAG, v.status || 'none') +
        (v.reason ? '<div class="adm-cell-sub" style="color:var(--mcc-danger);margin-top:4px">原因：' + esc(v.reason) + '</div>' : '') +
        (v.validUntil ? '<div class="adm-cell-sub">有效期至 ' + esc(v.validUntil) + '</div>' : '') +
      '</td>' +
      '<td>' + actions + '</td></tr>';
  }

  function verifyApprove(userId) {
    var u = (state.rows.verifications || []).find(function (x) { return x.userId === userId; });
    confirmDialog({
      title: '通过学生认证',
      message: '确认通过「' + (u ? u.nickname : userId) + '」的认证？通过后有效期为一年，并会向该用户发送通知。',
      confirmText: '确认通过',
    }).then(function (ok) {
      if (!ok) return;
      api('POST', '/admin/verifications/' + encodeURIComponent(userId) + '/review', { approve: true })
        .then(function () {
          toast('已通过 ' + (u ? u.nickname : userId) + ' 的认证', 'success');
          refreshBadges();
          renderVerifications($('#view-root'));
        }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  function verifyReject(userId) {
    var u = (state.rows.verifications || []).find(function (x) { return x.userId === userId; });
    formDialog({
      title: '驳回认证 · ' + (u ? u.nickname : userId),
      description: '驳回后用户可修改材料重新提交，理由会展示给用户。',
      submitText: '确认驳回',
      danger: true,
      fields: [
        { name: 'reason', label: '驳回理由', type: 'textarea', required: true,
          placeholder: '例如：学生证照片模糊无法核对，请重新上传清晰照片' },
      ],
    }).then(function (v) {
      if (!v) return;
      api('POST', '/admin/verifications/' + encodeURIComponent(userId) + '/review',
        { approve: false, reason: v.reason })
        .then(function () {
          toast('已驳回并通知用户', 'success');
          refreshBadges();
          renderVerifications($('#view-root'));
        }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  // ========================================================== 内容审核
  function renderItems(root) {
    var tab = state.tabs.items;
    root.innerHTML = '<div id="adm-items-tabs">' + tabsHtml('items', tab, [
      { key: 'pending', label: '待审核' }, { key: 'approved', label: '已通过' },
      { key: 'hidden', label: '已下架' }, { key: 'all', label: '全部' },
    ]) + '</div><div id="adm-items-body">' + skeletonRows(4) + '</div>';
    bindTabs('items', function () { renderItems(root); });

    return api('GET', '/admin/items?review=' + encodeURIComponent(tab))
      .then(function (d) {
        state.rows.items = d.list;
        window.__admRetry = function () { renderItems(root); };
        rowPainters.items = function () { paintItemsBody(); };
        paintItemsBody();
      })
      .catch(function (err) {
        $('#adm-items-body', root).innerHTML = errorState(err.message);
      });
  }

  function paintItemsBody() {
    var body = $('#adm-items-body');
    if (!body) return;
    var rows = filteredRows(state.rows.items || [], function (i) {
      return [i.title, i.owner, i.ownerId, i.category, i.kind, i.status, i.review];
    });
    if (!rows.length) {
      body.innerHTML = emptyState(state.keyword ? '没有匹配的物品' : '该状态下暂无物品', '🏷️');
      return;
    }
    body.innerHTML = '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
      '<th>物品</th><th>物主</th><th>分类</th><th>审核 / 状态</th><th>举报</th><th>发布时间</th><th style="min-width:200px">操作</th>' +
      '</tr></thead><tbody>' + rows.map(itemRowHtml).join('') + '</tbody></table></div>';
    $$('[data-item-action]', body).forEach(function (b) {
      b.addEventListener('click', function () {
        itemAction(b.getAttribute('data-item-id'), b.getAttribute('data-item-action'));
      });
    });
  }

  function itemRowHtml(i) {
    var art = i.art || {};
    var actions = '<div class="adm-cell-actions">' +
      '<button class="adm-btn adm-btn--success adm-btn--sm" data-item-action="approve" data-item-id="' + esc(i.id) + '">通过</button>' +
      '<button class="adm-btn adm-btn--danger-ghost adm-btn--sm" data-item-action="hide" data-item-id="' + esc(i.id) + '">下架</button>' +
      '<button class="adm-btn adm-btn--default adm-btn--sm" data-item-action="pending" data-item-id="' + esc(i.id) + '">退回</button>' +
      '</div>';
    return '<tr class="' + (i.review === 'pending' ? 'is-flagged' : '') + '">' +
      '<td><div class="adm-item-cell"><span class="adm-item-art" style="background:' +
        esc('linear-gradient(135deg,' + (art.from || '#eee') + ',' + (art.to || '#ddd') + ')') + '">' +
        esc(art.emoji || '📦') + '</span><div><div class="adm-cell-main">' + esc(i.title) + '</div>' +
        '<div class="adm-cell-sub">' + esc(i.id) + ' · ' + (i.kind === 'wish' ? '心愿' : '闲置') + '</div></div></div></td>' +
      '<td><div class="adm-cell-main">' + esc(i.owner) + '</div><div class="adm-cell-sub">' + esc(i.ownerId) + '</div></td>' +
      '<td><span class="adm-tag adm-tag--kind">' + esc(i.category || '—') + '</span></td>' +
      '<td><div style="display:flex;gap:6px;flex-wrap:wrap">' + tag(REVIEW_TAG, i.review) + tag(ITEM_STATUS_TAG, i.status) + '</div></td>' +
      '<td class="adm-num">' + (i.reportCount || 0) + '</td>' +
      '<td class="adm-num">' + fmtTime(i.createdAt) + '</td>' +
      '<td>' + actions + '</td></tr>';
  }

  function itemAction(id, action) {
    var item = (state.rows.items || []).find(function (x) { return x.id === id; });
    var labelMap = { approve: '通过审核', hide: '下架物品', pending: '退回待审' };
    if (action === 'approve') {
      confirmDialog({
        title: '通过内容审核',
        message: '确认通过「' + (item ? item.title : id) + '」？通过后将在广场与详情可见。',
        confirmText: '确认通过',
      }).then(function (ok) {
        if (!ok) return;
        doItemAction(id, action, '');
      });
      return;
    }
    formDialog({
      title: labelMap[action] + ' · ' + (item ? item.title : id),
      description: action === 'hide'
        ? '下架后广场与详情均不可见，不会删除数据，并会通知物主。'
        : '退回后内容进入待审核队列，等待物主修改或重新提交。',
      submitText: '确认' + labelMap[action],
      danger: action === 'hide',
      fields: [
        { name: 'reason', label: '处理说明（可选）', type: 'textarea', required: false,
          placeholder: action === 'hide' ? '例如：含交易引导 / 疑似商业化内容' : '例如：请补充物品成色与实拍图' },
      ],
    }).then(function (v) {
      if (!v) return;
      doItemAction(id, action, v.reason);
    });
  }

  function doItemAction(id, action, reason) {
    api('POST', '/admin/items/' + encodeURIComponent(id) + '/review', { action: action, reason: reason })
      .then(function (data) {
        toast('已更新审核状态：' + (data && data.review ? data.review : action), 'success');
        refreshBadges();
        renderItems($('#view-root'));
      }).catch(function (err) { toast(err.message, 'error'); });
  }

  // ========================================================== 举报处理
  function renderReports(root) {
    var tab = state.tabs.reports;
    root.innerHTML = '<div id="adm-reports-tabs">' + tabsHtml('reports', tab, [
      { key: 'open', label: '待处理' }, { key: 'resolved', label: '已处理' }, { key: 'all', label: '全部' },
    ]) + '</div><div id="adm-reports-body">' + skeletonRows(3) + '</div>';
    bindTabs('reports', function () { renderReports(root); });

    return api('GET', '/admin/reports?status=' + encodeURIComponent(tab))
      .then(function (d) {
        state.rows.reports = d.list;
        window.__admRetry = function () { renderReports(root); };
        rowPainters.reports = function () { paintReportsBody(); };
        paintReportsBody();
      })
      .catch(function (err) {
        $('#adm-reports-body', root).innerHTML = errorState(err.message);
      });
  }

  function paintReportsBody() {
    var body = $('#adm-reports-body');
    if (!body) return;
    var rows = filteredRows(state.rows.reports || [], function (r) {
      return [r.reporter, r.target, r.targetLabel, r.reason, r.detail, r.status, r.resolution];
    });
    if (!rows.length) {
      body.innerHTML = emptyState(state.keyword ? '没有匹配的举报' : '该状态下暂无举报', '⚑');
      return;
    }
    body.innerHTML = '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
      '<th>举报人</th><th>对象</th><th>原因</th><th>详情 / 处置结果</th><th>时间</th><th>状态</th><th style="min-width:120px">操作</th>' +
      '</tr></thead><tbody>' + rows.map(reportRowHtml).join('') + '</tbody></table></div>';
    $$('[data-report-resolve]', body).forEach(function (b) {
      b.addEventListener('click', function () { reportResolve(b.getAttribute('data-report-resolve')); });
    });
  }

  var TARGET_TYPE_LABEL = { item: '物品', user: '用户', story: '故事', exchange: '交换单' };

  function reportRowHtml(r) {
    var open = r.status === 'open';
    var action = open
      ? '<button class="adm-btn adm-btn--primary adm-btn--sm" data-report-resolve="' + esc(r.id) + '">处置</button>'
      : '<small class="mcc-faint">' + fmtTime(r.resolvedAt) + '</small>';
    return '<tr class="' + (open ? 'is-flagged' : '') + '">' +
      '<td><div class="adm-cell-main">' + esc(r.reporter) + '</div><div class="adm-cell-sub">' + esc(r.reporterId) + '</div></td>' +
      '<td><div class="adm-cell-main"><span class="adm-tag adm-tag--kind">' +
        esc(TARGET_TYPE_LABEL[r.targetType] || r.targetType) + '</span>' +
        ' <span style="margin-left:4px">' + esc(r.target) + '</span></div>' +
        '<div class="adm-cell-sub">' + esc(r.targetId) + '</div></td>' +
      '<td><span class="adm-tag adm-tag--pending">' + esc(r.reason) + '</span></td>' +
      '<td class="adm-cell-detail">' + esc(r.detail || '—') +
        (r.resolution ? '<div style="margin-top:6px;color:var(--mcc-success)">✓ ' + esc(r.resolution) + '</div>' : '') +
      '</td>' +
      '<td class="adm-num">' + fmtTime(r.createdAt) + '</td>' +
      '<td>' + tag(REPORT_STATUS_TAG, r.status) + '</td>' +
      '<td>' + action + '</td></tr>';
  }

  function reportResolve(id) {
    var r = (state.rows.reports || []).find(function (x) { return x.id === id; });
    formDialog({
      title: '处置举报 · ' + id,
      description: r ? (r.reason + '：' + (r.detail || '')) : '',
      submitText: '提交处置',
      fields: [
        { name: 'resolution', label: '处置结果说明', type: 'textarea', required: true,
          placeholder: '例如：核实描述不符，已下架物品并警告物主' },
        {
          name: 'action', label: '处置动作', type: 'select', required: true, value: 'none',
          options: [
            { value: 'none', label: '仅记录' },
            { value: 'hideItem', label: '下架相关物品（物品类举报）' },
            { value: 'warnUser', label: '警告相关用户' },
          ],
        },
      ],
    }).then(function (v) {
      if (!v) return;
      api('POST', '/admin/reports/' + encodeURIComponent(id) + '/resolve',
        { resolution: v.resolution, action: v.action })
        .then(function () {
          toast('举报已处置', 'success');
          refreshBadges();
          renderReports($('#view-root'));
        }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  // ========================================================== 交换异常
  function renderExchanges(root) {
    var tab = state.tabs.exchanges;
    root.innerHTML = '<div id="adm-ex-tabs">' + tabsHtml('exchanges', tab, [
      { key: 'abnormal', label: '异常队列' }, { key: 'all', label: '全部交换单' },
    ]) + '</div><div id="adm-ex-body">' + skeletonRows(2) + '</div>';
    bindTabs('exchanges', function () { renderExchanges(root); });

    return api('GET', '/admin/exchanges?status=' + encodeURIComponent(tab))
      .then(function (d) {
        state.rows.exchanges = d.list;
        window.__admRetry = function () { renderExchanges(root); };
        rowPainters.exchanges = function () { paintExchangesBody(); };
        paintExchangesBody();
      })
      .catch(function (err) {
        $('#adm-ex-body', root).innerHTML = errorState(err.message);
      });
  }

  function paintExchangesBody() {
    var body = $('#adm-ex-body');
    if (!body) return;
    var rows = filteredRows(state.rows.exchanges || [], function (e) {
      return [e.id, e.requester && e.requester.nickname, e.responder && e.responder.nickname,
        e.meetTime, e.meetPlace, e.abnormalReason, e.status];
    });
    if (!rows.length) {
      body.innerHTML = emptyState(state.keyword ? '没有匹配的交换单' : '当前没有异常交换单', '⇄');
      return;
    }
    body.innerHTML = '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
      '<th>交换单 / 双方</th><th>物品快照</th><th>约定</th><th>异常原因</th><th>创建时间</th><th>状态</th><th style="min-width:110px">操作</th>' +
      '</tr></thead><tbody>' + rows.map(exchangeRowHtml).join('') + '</tbody></table></div>';
    $$('[data-ex-detail]', body).forEach(function (b) {
      b.addEventListener('click', function () { openExchangeDetail(b.getAttribute('data-ex-detail')); });
    });
  }

  function exchangeRowHtml(e) {
    var r = e.requester || {};
    var p = e.responder || {};
    var rs = (e.snapshot && e.snapshot.requester) || {};
    var ps = (e.snapshot && e.snapshot.responder) || {};
    return '<tr class="' + (e.status === 'abnormal' ? 'is-flagged' : '') + '">' +
      '<td><div class="adm-cell-main">' + esc(e.id) + '</div>' +
        '<div class="adm-cell-sub">' + esc(r.nickname || '?') + ' ⇄ ' + esc(p.nickname || '?') + '</div></td>' +
      '<td><div class="adm-cell-sub" style="color:var(--mcc-ink)">' +
        esc(rs.title || '—') + ' ⇄ ' + esc(ps.title || '—') + '</div></td>' +
      '<td><div class="adm-cell-main">' + esc(e.meetTime || '—') + '</div>' +
        '<div class="adm-cell-sub">' + esc(e.meetPlace || '—') + '</div></td>' +
      '<td class="adm-cell-detail" style="max-width:220px">' + esc(e.abnormalReason || '—') + '</td>' +
      '<td class="adm-num">' + fmtTime(e.createdAt) + '</td>' +
      '<td>' + tag(EX_STATUS_TAG, e.status) + '</td>' +
      '<td><button class="adm-btn adm-btn--default adm-btn--sm" data-ex-detail="' + esc(e.id) + '">详情 / 处置</button></td></tr>';
  }

  function snapshotParty(title, snap, role) {
    var art = (snap && snap.art) || {};
    return '<div class="adm-ex-detail__party"><h4>' + role + '</h4>' +
      '<div class="adm-item-cell"><span class="adm-item-art" style="background:linear-gradient(135deg,' +
      esc(art.from || '#eee') + ',' + esc(art.to || '#ddd') + ')">' + esc(art.emoji || '📦') + '</span>' +
      '<div><div class="adm-cell-main">' + esc(snap.title || title || '—') + '</div>' +
      '<div class="adm-cell-sub">' + esc(snap.condition || '') + (snap.flaws ? ' · ' + esc(snap.flaws) : '') + '</div></div></div></div>';
  }

  function openExchangeDetail(id) {
    var e = (state.rows.exchanges || []).find(function (x) { return x.id === id; });
    if (!e) return;
    var s = e.snapshot || {};
    var canResolve = e.status === 'abnormal';
    var timeline = (e.timeline || []).slice().reverse().map(function (t) {
      return '<div class="adm-timeline__item"><div>' + esc(t.text) + '</div>' +
        '<div class="adm-timeline__at">' + fmtTime(t.at) + '</div></div>';
    }).join('') || '<div class="mcc-faint">暂无时间线</div>';

    var bodyHtml =
      (e.abnormalReason ? '<div class="adm-abnormal-box">⚠️ 异常原因：' + esc(e.abnormalReason) + '</div>' : '') +
      '<div class="adm-ex-detail__parties">' +
        snapshotParty(e.requester && e.requester.nickname, s.requester,
          '发起方 · ' + (e.requester && e.requester.nickname || '')) +
        '<span class="adm-ex-detail__arrow">⇄</span>' +
        snapshotParty(e.responder && e.responder.nickname, s.responder,
          '回应方 · ' + (e.responder && e.responder.nickname || '')) +
      '</div>' +
      '<dl class="adm-ex-detail__meta">' +
        '<dt>交换单号</dt><dd class="adm-num">' + esc(e.id) + '</dd>' +
        '<dt>状态</dt><dd>' + tag(EX_STATUS_TAG, e.status) + '</dd>' +
        '<dt>约定时间</dt><dd>' + esc(e.meetTime || '—') + '</dd>' +
        '<dt>约定地点</dt><dd>' + esc(e.meetPlace || '—') + '</dd>' +
        '<dt>创建时间</dt><dd class="adm-num">' + fmtTime(e.createdAt) + '</dd>' +
        '<dt>完成时间</dt><dd class="adm-num">' + fmtTime(e.completedAt) + '</dd>' +
        '<dt>感谢数</dt><dd>' + (e.feedbackCount || 0) + '</dd>' +
      '</dl>' +
      '<h4 style="font-size:13px;margin:4px 0 10px">时间线</h4>' +
      '<div class="adm-timeline">' + timeline + '</div>';

    var modal = openModal(
      '<div class="adm-modal__head"><div><h3 class="adm-modal__title">交换单 ' + esc(e.id) + '</h3>' +
      '<div class="mcc-faint" style="margin-top:2px">' +
      esc((e.requester && e.requester.nickname) + ' ⇄ ' + (e.responder && e.responder.nickname)) + '</div></div>' +
      '<button class="adm-modal__close" type="button">×</button></div>' +
      '<div class="adm-modal__body">' + bodyHtml + '</div>' +
      '<div class="adm-modal__foot">' +
        '<button type="button" class="adm-btn adm-btn--default" data-act="close">关闭</button>' +
        (canResolve
          ? '<button type="button" class="adm-btn adm-btn--danger" data-act="cancel-ex">取消交换</button>' +
            '<button type="button" class="adm-btn adm-btn--success" data-act="complete-ex">标记完成</button>'
          : '<span class="mcc-faint" style="margin-right:auto">该交换单当前状态不可介入处置</span>') +
      '</div>',
      { wide: true }
    );
    $('[data-act=close]', modal).onclick = closeModal;
    var cancelBtn = $('[data-act=cancel-ex]', modal);
    var completeBtn = $('[data-act=complete-ex]', modal);
    if (cancelBtn) {
      cancelBtn.onclick = function () {
        closeModal();
        exchangeResolve(id, 'cancel');
      };
    }
    if (completeBtn) {
      completeBtn.onclick = function () {
        closeModal();
        exchangeResolve(id, 'complete');
      };
    }
  }

  function exchangeResolve(id, action) {
    var isCancel = action === 'cancel';
    formDialog({
      title: isCancel ? '取消异常交换 · ' + id : '标记交换完成 · ' + id,
      description: isCancel
        ? '取消后交换单置为 cancelled：仍处于 reserved 的关联物品会恢复 available，已 exchanged 的不会回改；双方将收到通知。'
        : '标记完成后交换单置为 completed，关联物品置为 exchanged；双方将收到通知并可留下感谢卡。',
      submitText: isCancel ? '确认取消' : '确认完成',
      danger: isCancel,
      fields: [
        { name: 'resolution', label: '处置说明（必填，写入时间线与审计）', type: 'textarea', required: true,
          placeholder: isCancel ? '例如：核实双方均无法履约，协商取消，物品恢复可交换'
            : '例如：双方线下已完成交接，平台核实后标记完成' },
      ],
    }).then(function (v) {
      if (!v) return;
      api('POST', '/admin/exchanges/' + encodeURIComponent(id) + '/resolve',
        { action: action, resolution: v.resolution })
        .then(function () {
          toast(isCancel ? '交换单已取消，物品按状态恢复' : '交换单已标记完成', 'success');
          refreshBadges();
          renderExchanges($('#view-root'));
        }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  // ---------------------------------------------------------- 启动
  if (state.token) {
    api('GET', '/admin/overview', undefined, { allow401: true })
      .then(function (d) {
        state.admin = { name: d ? '南山大学 · 试点管理员' : '' };
        showApp();
        setBadge('verifications', d.queue.verifications);
        setBadge('items', d.queue.items);
        setBadge('reports', d.queue.reports);
        setBadge('exchanges', d.queue.abnormal);
      })
      .catch(function () { showLogin(); });
  } else {
    showLogin();
  }
})();
