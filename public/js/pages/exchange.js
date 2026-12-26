// A6 · 交换单详情页
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import {
  artStyle,
  avatar,
  closeSheet,
  confirmDialog,
  esc,
  sheet,
  timeAgo,
  toast,
} from '../core/ui.js';

const CSS_ID = 'mcc-a6-exchange-css';
const CSS_HREF = '/css/pages/exchange.css';

const STATUS = {
  requested: { label: '等待对方同意', hint: '对方同意后，就可以确认时间地点了', tone: 'wait' },
  agreed: { label: '等待双方确认', hint: '确认时间与地点后，记得当面验货', tone: 'progress' },
  confirmed: { label: '待线下交付', hint: '在校园公共区域见面，当面验货更安心', tone: 'ready' },
  completed: { label: '交换完成', hint: '去留一张感谢卡，把这次交换存进纪念册', tone: 'done' },
  cancelled: { label: '交换已取消', hint: '物品已恢复为可交换状态', tone: 'muted' },
  abnormal: { label: '交换异常', hint: '平台已收到反馈，会尽快介入处理', tone: 'danger' },
};

const ACTIONS = {
  agree: { label: '同意交换', variant: 'primary' },
  confirm: { label: '确认时间地点', variant: 'primary' },
  complete: { label: '我已完成交换', variant: 'accent' },
  feedback: { label: '去留感谢卡', variant: 'accent' },
};

function useCss() {
  if (document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = CSS_HREF;
  document.head.appendChild(link);
}

function itemBlock(snapshot, tag, tone) {
  const art = snapshot.art || {};
  return `
    <div class="ex-item ex-item--${tone}">
      <span class="ex-item__tag">${esc(tag)}</span>
      <span class="ex-item__art" style="${artStyle(art)}">${esc(art.emoji || '📦')}</span>
      <strong class="ex-item__title">${esc(snapshot.title)}</strong>
      <span class="ex-item__meta">${esc(snapshot.condition || '')}</span>
      <span class="ex-item__flaw">${esc(snapshot.flaws || '无明显瑕疵')}</span>
    </div>`;
}

export default {
  async render({ el, params }) {
    useCss();
    document.body.classList.add('a6-detail');
    const id = params.id;
    let ex = null;
    let timer = null;
    let destroyed = false;
    let signature = '';

    el.innerHTML = `<div class="ex-page"><div class="ex-loading">
      <span class="mcc-skeleton ex-loading__hero"></span>
      <span class="mcc-skeleton ex-loading__block"></span>
      <span class="mcc-skeleton ex-loading__block"></span>
    </div></div>`;

    const page = el.querySelector('.ex-page');

    function stepState() {
      const done = [
        true,
        (ex.agreedBy || []).length > 0,
        (ex.confirmedBy || []).length >= 2,
        ex.status === 'completed',
        ex.status === 'completed',
      ];
      let current = done.findIndex((d) => !d);
      if (ex.status === 'cancelled' || ex.status === 'abnormal') current = -1;
      return { done, current };
    }

    function stepperHtml() {
      const steps = ['发起', '同意', '双方确认', '线下交付', '完成'];
      const { done, current } = stepState();
      return `<div class="ex-steps ${['cancelled', 'abnormal'].includes(ex.status) ? 'is-muted' : ''}">
        ${steps
          .map(
            (label, i) => `<div class="ex-step ${done[i] ? 'is-done' : ''} ${i === current ? 'is-current' : ''}">
              <span class="ex-step__dot">${done[i] ? icon('check', 11) : i + 1}</span>
              <span class="ex-step__label">${label}</span>
              ${i < steps.length - 1 ? '<i class="ex-step__line"></i>' : ''}
            </div>`
          )
          .join('')}
      </div>`;
    }

    function actionsBar() {
      const list = ex.actions || [];
      const primary = list.find((a) => ACTIONS[a]);
      let html = '';
      if (primary) {
        const conf = ACTIONS[primary];
        html = `<button class="mcc-btn mcc-btn--${conf.variant} ex-primary" data-act="${primary}" type="button">${conf.label}</button>`;
      } else if (ex.status === 'completed') {
        html = `<a class="mcc-btn mcc-btn--ghost ex-primary" href="#/memories">查看纪念册</a>`;
      } else if (ex.status === 'requested') {
        html = `<button class="mcc-btn mcc-btn--ghost ex-primary" disabled type="button">等待对方同意</button>`;
      } else if (ex.status === 'agreed') {
        html = `<button class="mcc-btn mcc-btn--ghost ex-primary" disabled type="button">等待对方确认</button>`;
      } else if (ex.status === 'confirmed') {
        html = `<button class="mcc-btn mcc-btn--ghost ex-primary" disabled type="button">等待对方完成</button>`;
      } else {
        html = `<a class="mcc-btn mcc-btn--ghost ex-primary" href="#/messages">去找对方聊聊</a>`;
      }
      const more = list.filter((a) => ['proposeMeet', 'cancel', 'reportAbnormal'].includes(a));
      return `<div class="ex-bar">
        ${more.length ? `<button class="ex-bar__more" data-more type="button" aria-label="更多操作">${icon('more', 20)}</button>` : ''}
        ${html}
      </div>`;
    }

    function render() {
      const meta = STATUS[ex.status] || STATUS.requested;
      const scrollEl = page.querySelector('.ex-scroll');
      const scrollTop = scrollEl ? scrollEl.scrollTop : 0;
      const mineTag = ex.myRole === 'requester' ? '我换出的' : '我换到的';
      const theirsTag = ex.myRole === 'requester' ? '对方换出的' : '对方换到的';
      const meetEditable = (ex.actions || []).includes('proposeMeet');
      const exchangeFeedbacks = ex.feedbacks || {};

      page.innerHTML = `
        <header class="ex-head">
          <button class="ex-iconbtn" data-back type="button" aria-label="返回">${icon('back', 21)}</button>
          <span class="ex-head__title">交换单</span>
          <span class="ex-head__id">#${esc(String(ex.id).slice(-4))}</span>
        </header>
        <div class="ex-scroll">
          <section class="ex-hero ex-hero--${meta.tone}">
            <div class="ex-hero__top">
              <span class="ex-hero__kicker">${icon('swap', 13)} 一次认真的约定</span>
              <span class="ex-hero__time">${timeAgo(ex.createdAt)}发起</span>
            </div>
            <h1>${esc(meta.label)}</h1>
            <p>${esc(meta.hint)}</p>
            <div class="ex-people">
              ${avatar(ex.requester, 34)}
              <span class="ex-people__name">${esc(ex.requester.nickname)}</span>
              <span class="ex-people__swap">${icon('swap', 16)}</span>
              <span class="ex-people__name">${esc(ex.responder.nickname)}</span>
              ${avatar(ex.responder, 34)}
            </div>
          </section>

          ${stepperHtml()}

          <section class="ex-section">
            <div class="ex-section__head">
              <h2>这次交换</h2>
              <span class="ex-section__hint">双方确认后物品会锁定</span>
            </div>
            <div class="ex-items">
              ${itemBlock(ex.mine, mineTag, 'mine')}
              <span class="ex-items__swap">${icon('swap', 18)}</span>
              ${itemBlock(ex.theirs, theirsTag, 'theirs')}
            </div>
          </section>

          <section class="ex-section ex-meet">
            <div class="ex-section__head">
              <h2>时间与地点</h2>
              ${meetEditable ? '<button class="ex-link" data-edit-meet type="button">修改约定</button>' : ''}
            </div>
            <div class="ex-meet__card">
              <div class="ex-meet__row"><span class="ex-meet__icon">${icon('clock', 17)}</span>
                <span><small>见面时间</small><strong>${esc(ex.meetTime || '待约定')}</strong></span>
              </div>
              <div class="ex-meet__row"><span class="ex-meet__icon">${icon('pin', 17)}</span>
                <span><small>见面地点</small><strong>${esc(ex.meetPlace || '待约定')}</strong></span>
              </div>
            </div>
            <p class="ex-tip">${icon('shield', 13)} 建议在图书馆、食堂门口等校园公共区域交付，当面验货。</p>
          </section>

          <section class="ex-section">
            <div class="ex-section__head"><h2>交换对象</h2></div>
            <button class="ex-party" data-party="${esc(ex.other.id)}" type="button">
              ${avatar(ex.other, 44)}
              <span class="ex-party__body">
                <strong>${esc(ex.other.nickname)} ${ex.other.verified ? '<em class="ex-verified">已认证</em>' : ''}</strong>
                <small>${esc(ex.other.college || '')} · ${esc(ex.other.grade || '')} · 已完成 ${ex.other.exchangeCount || 0} 次交换</small>
              </span>
              ${icon('arrow', 16)}
            </button>
            ${ex.conversationId ? `<a class="ex-chat-link" href="#/chat/${ex.conversationId}">${icon('chat', 15)} 回到对话</a>` : ''}
          </section>

          ${ex.status === 'completed' ? `<section class="ex-section">
            <div class="ex-section__head"><h2>交换之后</h2></div>
            <div class="ex-thanks">
              <span class="ex-thanks__icon">${icon('gift', 18)}</span>
              <div>
                <strong>${exchangeFeedbacks.count ? `已有 ${exchangeFeedbacks.count} 张感谢卡` : '还差一张感谢卡'}</strong>
                <p>${exchangeFeedbacks.count ? '感谢会默认只对你们两人可见，也可以公开成广场故事。' : '给新主人留一句话，会让这次交换被记住。'}</p>
              </div>
              <a class="ex-link" href="#/thanks/${ex.id}">${exchangeFeedbacks.mine ? '查看' : '去写'}</a>
            </div>
          </section>` : ''}

          <section class="ex-section">
            <div class="ex-section__head"><h2>过程记录</h2></div>
            <ol class="ex-timeline">
              ${(ex.timeline || [])
                .map(
                  (t, i) => `<li class="${i === (ex.timeline || []).length - 1 ? 'is-last' : ''}">
                    <span class="ex-timeline__dot"></span>
                    <div><p>${esc(t.text)}</p><small>${timeAgo(t.at)}</small></div>
                  </li>`
                )
                .join('')}
            </ol>
          </section>

          ${ex.abnormalReason ? `<div class="ex-alert">${icon('shield', 15)} 异常说明：${esc(ex.abnormalReason)}</div>` : ''}
          <div class="ex-footnote">交换全程免费。不要向对方转账，也不要交换贵重物品。</div>
        </div>
        ${actionsBar()}`;

      page.querySelector('[data-party]')?.addEventListener('click', (e) => {
        location.hash = `#/u/${e.currentTarget.dataset.party}`;
      });
      page.querySelector('[data-edit-meet]')?.addEventListener('click', openMeetSheet);
      page.querySelector('[data-more]')?.addEventListener('click', openMore);
      page.querySelector('[data-act]')?.addEventListener('click', (e) => onPrimary(e.currentTarget.dataset.act));

      if (scrollEl) page.querySelector('.ex-scroll').scrollTop = scrollTop;
    }

    async function refresh(silent) {
      const d = await api.get(`/api/v1/exchanges/${id}`);
      const next = d.exchange || d;
      const sig = JSON.stringify({
        status: next.status,
        actions: next.actions,
        meetTime: next.meetTime,
        meetPlace: next.meetPlace,
        timeline: (next.timeline || []).length,
        feedbackCount: next.feedbacks && next.feedbacks.count,
      });
      if (!ex || sig !== signature) {
        ex = next;
        signature = sig;
        render();
      } else if (!silent) {
        ex = next;
      }
    }

    async function act(action, payload, successMessage) {
      try {
        const res = await api.post(`/api/v1/exchanges/${id}/actions`, { action, ...(payload || {}) });
        ex = res.exchange || res;
        signature = '';
        render();
        toast(successMessage, 'success');
      } catch (err) {
        toast(err.message || '操作失败', 'error');
      }
    }

    function onPrimary(action) {
      if (action === 'feedback') {
        location.hash = `#/thanks/${id}`;
        return;
      }
      if (action === 'agree') {
        confirmDialog({
          title: '同意这次交换？',
          desc: '同意后请与对方确认时间地点，并按约定见面。',
          confirmText: '同意交换',
          onConfirm: () => act('agree', {}, '你已同意这次交换'),
        });
        return;
      }
      if (action === 'confirm') {
        act('confirm', {}, '已确认时间地点');
        return;
      }
      if (action === 'complete') {
        confirmDialog({
          title: '确认已完成交换？',
          desc: '请确认你们已经见面、验货并完成交换。完成后可以互留感谢卡。',
          confirmText: '已完成',
          onConfirm: () => act('complete', {}, '等对方确认后即完成'),
        });
      }
    }

    function openMeetSheet() {
      sheet({
        title: '修改约定',
        body: `
          <p class="ex-sheet__hint">修改后需要双方重新确认，之前的确认为失效。</p>
          <label class="ex-field"><span>时间</span><input id="ex-time" maxlength="40" value="${esc(ex.meetTime || '')}" placeholder="例如：周三 15:00" /></label>
          <label class="ex-field"><span>地点</span><input id="ex-place" maxlength="60" value="${esc(ex.meetPlace || '')}" placeholder="例如：东区图书馆门口" /></label>`,
        actions: [
          { text: '取消', variant: 'ghost' },
          {
            text: '保存并通知对方',
            variant: 'primary',
            keepOpen: true,
            onClick: async () => {
              const time = document.querySelector('#ex-time')?.value.trim();
              const place = document.querySelector('#ex-place')?.value.trim();
              if (!time || !place) {
                toast('时间和地点都要填');
                return;
              }
              closeSheet();
              await act('proposeMeet', { meetTime: time, meetPlace: place }, '已更新约定，等待对方确认');
            },
          },
        ],
      });
    }

    function openMore() {
      sheet({
        title: '交换单操作',
        body: `<div class="ex-menu">
          ${(ex.actions || []).includes('proposeMeet') ? `<button data-op="meet" type="button"><span>${icon('clock', 18)} 修改时间地点</span><em>${icon('arrow', 14)}</em></button>` : ''}
          ${(ex.actions || []).includes('cancel') ? `<button data-op="cancel" type="button" class="is-danger"><span>${icon('close', 18)} 取消交换</span><em>${icon('arrow', 14)}</em></button>` : ''}
          ${(ex.actions || []).includes('reportAbnormal') ? `<button data-op="abnormal" type="button" class="is-danger"><span>${icon('shield', 18)} 反馈异常</span><em>${icon('arrow', 14)}</em></button>` : ''}
        </div>`,
        onMount: (wrap) => {
          wrap.querySelectorAll('[data-op]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const op = btn.dataset.op;
              closeSheet();
              setTimeout(() => {
                if (op === 'meet') openMeetSheet();
                else if (op === 'cancel') openReasonSheet('cancel');
                else openReasonSheet('abnormal');
              }, 60);
            });
          });
        },
      });
    }

    function openReasonSheet(kind) {
      const isCancel = kind === 'cancel';
      const reasons = isCancel
        ? ['时间对不上', '物品状态有变化', '暂时不想换了', '其他原因']
        : ['对方未到约定地点', '描述与实物不符', '沟通中出现不适', '其他原因'];
      sheet({
        title: isCancel ? '取消这次交换' : '反馈交换异常',
        body: `
          <p class="ex-sheet__hint">${isCancel ? '取消后物品会恢复为可交换，并通知对方。' : '平台会记录并介入处理，请尽量写清情况。'}</p>
          <div class="ex-reasons">${reasons
            .map(
              (r) =>
                `<label class="ex-reason"><input type="radio" name="ex-reason" value="${r}" /><span>${r}</span></label>`
            )
            .join('')}</div>
          <label class="ex-field"><span>补充说明</span><textarea id="ex-reason-detail" rows="3" maxlength="120" placeholder="选填"></textarea></label>`,
        actions: [
          { text: '返回', variant: 'ghost' },
          {
            text: isCancel ? '确认取消' : '提交反馈',
            variant: 'danger',
            keepOpen: true,
            onClick: async () => {
              const reasonInput = document.querySelector('input[name="ex-reason"]:checked');
              if (!reasonInput) {
                toast('请选择一个原因');
                return;
              }
              const reason = reasonInput.value;
              const detail = document.querySelector('#ex-reason-detail')?.value.trim();
              closeSheet();
              await act(
                isCancel ? 'cancel' : 'reportAbnormal',
                { reason: detail ? `${reason}：${detail}` : reason },
                isCancel ? '交换已取消' : '已提交异常反馈'
              );
            },
          },
        ],
      });
    }

    page.addEventListener('click', (e) => {
      const back = e.target.closest('[data-back]');
      if (back) {
        if (history.length > 1) history.back();
        else location.hash = '#/messages';
      }
    });

    try {
      await refresh(true);
    } catch (err) {
      page.innerHTML = `<div class="ex-error">
        <h1>交换单打不开</h1>
        <p>${esc(err.message || '请稍后再试')}</p>
        <a class="mcc-btn mcc-btn--ghost" href="#/messages">返回消息</a>
      </div>`;
      return;
    }

    timer = setInterval(async () => {
      if (destroyed) return;
      if (document.querySelector('.mcc-sheet-wrap')) return;
      try {
        await refresh(true);
      } catch (err) {
        // 静默
      }
    }, 2500);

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
