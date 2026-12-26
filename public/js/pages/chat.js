// A6 · 一对一聊天页
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import {
  avatar,
  artStyle,
  closeSheet,
  esc,
  sheet,
  timeAgo,
  toast,
  confirmDialog,
} from '../core/ui.js';

const CSS_ID = 'mcc-a6-chat-css';
const CSS_HREF = '/css/pages/chat.css';

const EX_LABEL = {
  requested: '等待对方同意',
  agreed: '待双方确认',
  confirmed: '待线下交付',
  completed: '已完成',
  cancelled: '已取消',
  abnormal: '异常处理中',
};

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function clock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const t = d.getTime();
  if (t >= start) return '今天';
  if (t >= start - 86400000) return '昨天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function itemStatusText(status) {
  return { available: '可交换', reserved: '交换中', exchanged: '已换出' }[status] || '可交换';
}

function offerOf(m) {
  if (m.offer) return m.offer;
  if (m.payload && m.payload.itemId) return m.payload;
  return {};
}

function meetOf(m) {
  if (m.payload && m.payload.time) return m.payload;
  return {};
}

export default {
  async render({ el, params }) {
    useCss();
    document.body.classList.add('a6-detail');
    const convId = params.id;
    let data = null;
    let messages = [];
    let timer = null;
    let destroyed = false;
    let lastSignature = '';

    el.innerHTML = `
      <div class="chat-page">
        <header class="chat-head">
          <button class="chat-iconbtn" data-back type="button" aria-label="返回">${icon('back', 21)}</button>
          <div class="chat-head__who">
            <span class="chat-head__avatar" id="chat-avatar"></span>
            <span class="chat-head__text">
              <strong id="chat-name">加载中…</strong>
              <small id="chat-sub">正在打开对话</small>
            </span>
          </div>
          <button class="chat-iconbtn" id="chat-more" type="button" aria-label="更多">${icon('more', 21)}</button>
        </header>
        <div id="chat-context" class="chat-context"></div>
        <div class="chat-stream" id="chat-stream">
          <div class="chat-loading">
            <span class="mcc-skeleton chat-loading__line"></span>
            <span class="mcc-skeleton chat-loading__line short"></span>
            <span class="mcc-skeleton chat-loading__line"></span>
          </div>
        </div>
        <div class="chat-composer">
          <div class="chat-quick" id="chat-quick"></div>
          <div class="chat-inputbar">
            <button class="chat-plus" id="chat-plus" type="button" aria-label="更多发送方式">${icon('plus', 20)}</button>
            <input id="chat-input" type="text" placeholder="说说你想怎么换…" autocomplete="off" maxlength="300" />
            <button class="chat-send" id="chat-send" type="button">发送</button>
          </div>
        </div>
      </div>`;

    const stream = el.querySelector('#chat-stream');
    const contextEl = el.querySelector('#chat-context');
    const input = el.querySelector('#chat-input');
    const sendBtn = el.querySelector('#chat-send');
    const quickEl = el.querySelector('#chat-quick');

    el.querySelector('[data-back]').addEventListener('click', () => {
      if (history.length > 1) history.back();
      else location.hash = '#/messages';
    });

    function renderHeader() {
      if (!data) return;
      const other = data.other || {};
      el.querySelector('#chat-avatar').innerHTML = avatar(other, 36);
      el.querySelector('#chat-name').textContent = other.nickname || '同学';
      el.querySelector('#chat-sub').innerHTML = other.verified
        ? `已认证 · ${esc(other.college || '')} ${esc(other.grade || '')}`
        : `${esc(other.college || '南山大学')} ${esc(other.grade || '')}`;
    }

    function renderContext() {
      if (!data) return;
      const item = data.item;
      const ex = data.exchange;
      contextEl.innerHTML = `
        ${item ? `<button class="chat-item" data-item="${esc(item.id)}" type="button">
          <span class="chat-item__art" style="${artStyle(item.art)}">${esc(item.art && item.art.emoji)}</span>
          <span class="chat-item__body">
            <span class="chat-item__kicker">正在聊这件东西</span>
            <strong>${esc(item.title)}</strong>
          </span>
          <span class="chat-item__status">${itemStatusText(item.status)}</span>
          ${icon('arrow', 16)}
        </button>` : ''}
        ${ex ? `<button class="chat-exchange" data-exchange="${esc(ex.id)}" type="button">
          <span class="chat-exchange__dot"></span>
          <span class="chat-exchange__body">
            <strong>交换单 · ${EX_LABEL[ex.status] || ex.status}</strong>
            <small>${esc(ex.meetTime || '时间待约定')} · ${esc(ex.meetPlace || '地点待约定')}</small>
          </span>
          <span class="chat-exchange__go">查看${icon('arrow', 14)}</span>
        </button>` : ''}`;
    }

    function renderMessage(m, index) {
      if (m.type === 'system') {
        return `<div class="chat-system"><span>${esc(m.text)}</span></div>`;
      }
      const mine = m.mine;
      const prev = messages[index - 1];
      const needDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
      const divider = needDay ? `<div class="chat-day"><span>${dayLabel(m.createdAt)}</span></div>` : '';
      const u = mine ? { nickname: '我' } : data.other;

      if (m.type === 'offer') {
        const offer = offerOf(m);
        return `${divider}
          <div class="chat-row ${mine ? 'is-me' : ''}">
            ${mine ? '' : avatar(u, 30)}
            <div class="chat-bubble-col">
              <div class="chat-offer ${mine ? 'is-me' : ''}">
                <span class="chat-offer__art" style="${artStyle(offer.art)}">${esc((offer.art && offer.art.emoji) || '🎁')}</span>
                <div class="chat-offer__body">
                  <span class="chat-offer__kicker">交换报价卡</span>
                  <strong>${esc(offer.title || '我的闲置')}</strong>
                  <span class="chat-offer__meta">${esc(offer.condition || '')}${offer.note ? ` · ${esc(offer.note)}` : ''}</span>
                </div>
                ${
                  !mine && !data.exchange
                    ? `<button class="chat-offer__cta" data-quote="${esc(offer.itemId)}" type="button">以此交换</button>`
                    : ''
                }
              </div>
              <span class="chat-time">${clock(m.createdAt)}</span>
            </div>
          </div>`;
      }

      if (m.type === 'meet') {
        const meet = meetOf(m);
        return `${divider}
          <div class="chat-row ${mine ? 'is-me' : ''}">
            ${mine ? '' : avatar(u, 30)}
            <div class="chat-bubble-col">
              <div class="chat-meet ${mine ? 'is-me' : ''}">
                <span class="chat-meet__kicker">${icon('pin', 13)} 约定见面</span>
                <strong>${esc(meet.time || '')}</strong>
                <span>${esc(meet.place || '')}</span>
              </div>
              <span class="chat-time">${clock(m.createdAt)}</span>
            </div>
          </div>`;
      }

      return `${divider}
        <div class="chat-row ${mine ? 'is-me' : ''}">
          ${mine ? '' : avatar(u, 30)}
          <div class="chat-bubble-col">
            <div class="chat-bubble">${esc(m.text)}</div>
            <span class="chat-time">${clock(m.createdAt)}</span>
          </div>
        </div>`;
    }

    function renderMessages(keepScroll) {
      const nearBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 120;
      if (!messages.length) {
        stream.innerHTML = `
          <div class="chat-empty">
            <span class="chat-empty__art">${icon('leaf', 22)}</span>
            <p>从这件东西开始聊吧。<br />先问问它的故事，比直接谈交换更容易。</p>
          </div>`;
      } else {
        stream.innerHTML = messages.map(renderMessage).join('');
      }
      if (!keepScroll || nearBottom) stream.scrollTop = stream.scrollHeight;
    }

    const QUICK = [
      '你想用什么来换？',
      '这件物品有什么故事？',
      '你最想换到的是什么？',
      '你们在哪个校区方便见面？',
    ];

    function renderQuick() {
      quickEl.innerHTML = QUICK.map(
        (q) => `<button class="chat-quick__chip" type="button" data-quick="${esc(q)}">${esc(q)}</button>`
      ).join('');
      quickEl.querySelectorAll('[data-quick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          input.value = btn.dataset.quick;
          input.focus();
        });
      });
    }

    async function load() {
      try {
        const d = await api.get(`/api/v1/conversations/${convId}`);
        data = d;
        messages = d.messages || [];
        lastSignature = `${messages.length}:${messages[messages.length - 1]?.id || ''}`;
        renderHeader();
        renderContext();
        renderQuick();
        renderMessages();
        api.post(`/api/v1/conversations/${convId}/read`).catch(() => {});
      } catch (err) {
        stream.innerHTML = `
          <div class="chat-empty">
            <p>${esc(err.message || '会话打不开')}</p>
            <a class="mcc-btn mcc-btn--ghost" href="#/messages">返回消息列表</a>
          </div>`;
        toast(err.message || '加载失败', 'error');
      }
    }

    async function poll() {
      if (destroyed || !data) return;
      try {
        const d = await api.get(`/api/v1/conversations/${convId}`);
        const sig = `${(d.messages || []).length}:${d.messages?.[d.messages.length - 1]?.id || ''}`;
        const exChanged = JSON.stringify(d.exchange) !== JSON.stringify(data.exchange);
        if (sig !== lastSignature) {
          data = d;
          messages = d.messages || [];
          lastSignature = sig;
          renderMessages(true);
          renderContext();
          api.post(`/api/v1/conversations/${convId}/read`).catch(() => {});
        } else if (exChanged) {
          data = d;
          renderContext();
        }
      } catch (err) {
        // 轮询失败保持静默
      }
    }

    async function sendText() {
      const text = input.value.trim();
      if (!text) {
        input.focus();
        return;
      }
      sendBtn.disabled = true;
      try {
        const res = await api.post(`/api/v1/conversations/${convId}/messages`, { type: 'text', text });
        if (res.message) {
          messages.push(res.message);
          lastSignature = `${messages.length}:${res.message.id}`;
        } else {
          await load();
        }
        input.value = '';
        renderMessages();
      } catch (err) {
        toast(err.message || '发送失败', 'error');
      } finally {
        sendBtn.disabled = false;
        input.focus();
      }
    }

    sendBtn.addEventListener('click', sendText);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendText();
      }
    });

    stream.addEventListener('click', (e) => {
      const quote = e.target.closest('[data-quote]');
      if (quote) {
        openExchangeSheet(quote.dataset.quote);
        return;
      }
      const row = e.target.closest('[data-item]');
      if (row) location.hash = `#/item/${row.dataset.item}`;
    });

    contextEl.addEventListener('click', (e) => {
      const item = e.target.closest('[data-item]');
      if (item) {
        location.hash = `#/item/${item.dataset.item}`;
        return;
      }
      const ex = e.target.closest('[data-exchange]');
      if (ex) location.hash = `#/exchange/${ex.dataset.exchange}`;
    });

    async function myItems() {
      const res = await api.get('/api/v1/items?kind=item');
      return (res.items || []).filter((i) => i.status !== 'exchanged' && i.review !== 'hidden');
    }

    function pickerHtml(items, selectedId) {
      if (!items.length) {
        return `<div class="chat-picker__empty">
          你还没有可交换的闲置，先去发布一件吧。
          <a class="mcc-btn mcc-btn--ghost" href="#/publish">去发布</a>
        </div>`;
      }
      return `<div class="chat-picker">${items
        .map(
          (i) => `<label class="chat-pick">
            <input type="radio" name="chat-pick" value="${esc(i.id)}" ${i.id === selectedId ? 'checked' : ''} />
            <span class="chat-pick__art" style="${artStyle(i.art)}">${esc(i.art && i.art.emoji)}</span>
            <span class="chat-pick__body">
              <strong>${esc(i.title)}</strong>
              <small>${esc(i.condition || '')} · ${itemStatusText(i.status)}</small>
            </span>
            <span class="chat-pick__dot"></span>
          </label>`
        )
        .join('')}</div>`;
    }

    async function openOfferSheet() {
      let items = [];
      try {
        items = await myItems();
      } catch (err) {
        toast(err.message || '加载失败', 'error');
        return;
      }
      sheet({
        title: '发送报价卡',
        body: `
          <p class="chat-sheet__hint">选一件你的闲置，让对方一眼看懂你想怎么换。</p>
          ${pickerHtml(items)}
          <label class="chat-field"><span>备注</span>
            <input id="chat-offer-note" maxlength="60" placeholder="例如：围巾洗过，没有起球" />
          </label>`,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '发送报价卡',
            variant: 'primary',
            keepOpen: true,
            onClick: async () => {
              const picked = document.querySelector('input[name="chat-pick"]:checked');
              if (!picked) {
                toast('先选一件你的闲置');
                return;
              }
              try {
                const note = document.querySelector('#chat-offer-note')?.value || '';
                const res = await api.post(`/api/v1/conversations/${convId}/messages`, {
                  type: 'offer',
                  itemId: picked.value,
                  note,
                });
                if (res.message) messages.push(res.message);
                closeSheet();
                renderMessages();
                toast('报价卡已发送', 'success');
              } catch (err) {
                toast(err.message || '发送失败', 'error');
              }
            },
          },
        ],
      });
    }

    function openMeetSheet() {
      const ex = data.exchange || {};
      sheet({
        title: '约定时间地点',
        body: `
          <p class="chat-sheet__hint">校内公共区域见面更安心，记得当面验货。</p>
          <label class="chat-field"><span>时间</span>
            <input id="chat-meet-time" maxlength="40" placeholder="例如：周三 15:00" value="${esc(ex.meetTime || '')}" />
          </label>
          <label class="chat-field"><span>地点</span>
            <input id="chat-meet-place" maxlength="60" placeholder="例如：东区图书馆门口" value="${esc(ex.meetPlace || '')}" />
          </label>`,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '发送约定卡',
            variant: 'primary',
            keepOpen: true,
            onClick: async () => {
              const time = document.querySelector('#chat-meet-time')?.value.trim();
              const place = document.querySelector('#chat-meet-place')?.value.trim();
              if (!time || !place) {
                toast('时间和地点都要填');
                return;
              }
              try {
                const res = await api.post(`/api/v1/conversations/${convId}/messages`, {
                  type: 'meet',
                  time,
                  place,
                });
                if (res.message) messages.push(res.message);
                closeSheet();
                renderMessages();
                toast('约定卡已发送', 'success');
              } catch (err) {
                toast(err.message || '发送失败', 'error');
              }
            },
          },
        ],
      });
    }

    async function openExchangeSheet(preselect) {
      if (!data.item) {
        toast('缺少物品信息');
        return;
      }
      if (data.exchange) {
        toast('这段对话已经有交换单了');
        return;
      }
      let items = [];
      try {
        items = await myItems();
      } catch (err) {
        toast(err.message || '加载失败', 'error');
        return;
      }
      if (!items.length) {
        toast('先发布一件闲置再来交换吧');
        return;
      }
      const preselectId = preselect || items[0].id;
      sheet({
        title: '发起交换单',
        body: `
          <p class="chat-sheet__hint">交换单会把双方物品、时间地点固定下来，双方确认后生效。</p>
          <div class="chat-sheet__label">换出我的</div>
          ${pickerHtml(items, preselectId)}
          <div class="chat-sheet__label">换到对方的</div>
          <div class="chat-target">
            <span class="chat-target__art" style="${artStyle(data.item.art)}">${esc(data.item.art && data.item.art.emoji)}</span>
            <span><strong>${esc(data.item.title)}</strong><small>${esc(data.item.condition || '')}</small></span>
          </div>
          <div class="chat-sheet__grid">
            <label class="chat-field"><span>时间</span><input id="chat-ex-time" maxlength="40" value="${esc(
              (data.exchange && data.exchange.meetTime) || '周三 15:00'
            )}" /></label>
            <label class="chat-field"><span>地点</span><input id="chat-ex-place" maxlength="60" value="${esc(
              (data.exchange && data.exchange.meetPlace) || '东区图书馆门口'
            )}" /></label>
          </div>`,
        actions: [
          { text: '再想想', variant: 'ghost' },
          {
            text: '发起交换单',
            variant: 'primary',
            keepOpen: true,
            onClick: async () => {
              const picked = document.querySelector('input[name="chat-pick"]:checked');
              const time = document.querySelector('#chat-ex-time')?.value.trim();
              const place = document.querySelector('#chat-ex-place')?.value.trim();
              if (!picked) {
                toast('选择你要换出的物品');
                return;
              }
              if (!time || !place) {
                toast('时间和地点都要填');
                return;
              }
              try {
                const res = await api.post('/api/v1/exchanges', {
                  conversationId: convId,
                  itemId: data.item.id,
                  offerItemId: picked.value,
                  meetTime: time,
                  meetPlace: place,
                });
                const ex = res.exchange || res;
                closeSheet();
                toast('交换单已发起', 'success');
                location.hash = `#/exchange/${ex.id}`;
              } catch (err) {
                toast(err.message || '发起失败', 'error');
              }
            },
          },
        ],
      });
    }

    async function reportSheet() {
      const reasons = ['骚扰', '描述不符', '疑似商业化', '其他'];
      sheet({
        title: '举报这段对话',
        body: `
          <p class="chat-sheet__hint">平台会保护举报人信息，核实后会尽快处理。</p>
          <div class="chat-reasons">${reasons
            .map(
              (r, i) =>
                `<label class="chat-reason"><input type="radio" name="chat-reason" value="${r}" ${
                  i === 0 ? 'checked' : ''
                } /><span>${r}</span></label>`
            )
            .join('')}</div>
          <label class="chat-field"><span>补充说明</span>
            <textarea id="chat-report-detail" rows="3" maxlength="200" placeholder="发生了什么？"></textarea>
          </label>`,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '提交举报',
            variant: 'danger',
            keepOpen: true,
            onClick: async () => {
              const reason = document.querySelector('input[name="chat-reason"]:checked')?.value || '其他';
              const detail = document.querySelector('#chat-report-detail')?.value || '';
              try {
                await api.post('/api/v1/reports', {
                  targetType: 'user',
                  targetId: data.other.id,
                  reason,
                  detail,
                });
                closeSheet();
                toast('已提交，平台会尽快核实', 'success');
              } catch (err) {
                toast(err.message || '提交失败', 'error');
              }
            },
          },
        ],
      });
    }

    function openMore() {
      if (!data) return;
      const muted = data.conversation.muted;
      sheet({
        title: '对话设置',
        body: `<div class="chat-menu">
          <button data-more="mute" type="button"><span>${icon('bell', 18)} 免打扰</span><em>${muted ? '已开启' : '关闭'}</em></button>
          <button data-more="profile" type="button"><span>${icon('user', 18)} 查看 TA 的主页</span><em>${icon('arrow', 14)}</em></button>
          <button data-more="report" type="button"><span>${icon('shield', 18)} 举报</span><em>${icon('arrow', 14)}</em></button>
          <button data-more="block" type="button" class="is-danger"><span>${icon('close', 18)} 拉黑</span><em>${icon('arrow', 14)}</em></button>
        </div>`,
        onMount: (wrap) => {
          wrap.querySelectorAll('[data-more]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const action = btn.dataset.more;
              closeSheet();
              if (action === 'mute') {
                try {
                  const res = await api.post(`/api/v1/conversations/${convId}/mute`, { muted: !muted });
                  data.conversation.muted = res.muted;
                  toast(res.muted ? '已开启免打扰' : '已关闭免打扰', 'success');
                } catch (err) {
                  toast(err.message || '操作失败', 'error');
                }
              } else if (action === 'profile') {
                location.hash = `#/u/${data.other.id}`;
              } else if (action === 'report') {
                reportSheet();
              } else if (action === 'block') {
                confirmDialog({
                  title: `拉黑 ${data.other.nickname}？`,
                  desc: '拉黑后你们将无法继续聊天，历史消息会保留。',
                  confirmText: '拉黑',
                  danger: true,
                  onConfirm: async () => {
                    try {
                      await api.post('/api/v1/me/block', { targetId: data.other.id, blocked: true });
                      toast('已拉黑', 'success');
                      setTimeout(() => {
                        location.hash = '#/messages';
                      }, 500);
                    } catch (err) {
                      toast(err.message || '操作失败', 'error');
                    }
                  },
                });
              }
            });
          });
        },
      });
    }

    el.querySelector('#chat-more').addEventListener('click', openMore);

    el.querySelector('#chat-plus').addEventListener('click', () => {
      sheet({
        title: '你想怎么聊',
        body: `<div class="chat-menu">
          <button data-send="offer" type="button"><span>${icon('gift', 18)} 发送报价卡</span><em>用一件闲置说明来意</em></button>
          <button data-send="meet" type="button"><span>${icon('pin', 18)} 约定时间地点</span><em>校内公共区域见面</em></button>
          <button data-send="exchange" type="button"><span>${icon('swap', 18)} 发起交换单</span><em>把约定固定下来</em></button>
        </div>`,
        onMount: (wrap) => {
          wrap.querySelectorAll('[data-send]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const kind = btn.dataset.send;
              closeSheet();
              setTimeout(() => {
                if (kind === 'offer') openOfferSheet();
                else if (kind === 'meet') openMeetSheet();
                else openExchangeSheet();
              }, 60);
            });
          });
        },
      });
    });

    await load();
    timer = setInterval(poll, 3000);

    this._cleanup = () => {
      destroyed = true;
      if (timer) clearInterval(timer);
      document.body.classList.remove('a6-detail');
    };
  },

  unmount() {
    if (this._cleanup) this._cleanup();
    document.body.classList.remove('a6-detail');
  },
};
