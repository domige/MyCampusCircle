// 学生认证页（OWNER: A5）
// 四态：none / pending / verified / rejected。
// none|rejected → 校园邮箱 + 材料表单（POST /verification）；
// pending → 审核中状态卡；verified → 证书卡。

import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon } from '../core/icons.js';
import {
  esc,
  topBar,
  fieldHTML,
  skeletonCards,
  errorState,
  handleApiError,
  toast,
  fmtDateTime,
} from '../core/ui.js';

let detach = null;

function formView(state, rejectedNote) {
  return `
    ${topBar({ title: '学生认证', fallback: '/me' })}
    <div class="mcc-container mcc-verify__body">
      <div class="mcc-verify__intro">
        <div class="mcc-verify__intro-ico">${icon('shield', 26)}</div>
        <h2>完成学生认证</h2>
        <p>校园邮箱 + 学生证（或录取通知书），<br/>通常 1 个工作日内完成审核</p>
      </div>
      ${
        rejectedNote
          ? `<div class="mcc-verify__rejected">
              ${icon('alert', 16)}
              <span>${esc(rejectedNote)}</span>
            </div>`
          : ''
      }
      <form class="mcc-form-card" id="verify-form" novalidate>
        ${fieldHTML({
          label: '校园邮箱',
          required: true,
          hint: '仅支持学校提供的 .edu.cn 邮箱',
          error: state.errors.email,
          control: `<input class="mcc-input" id="verify-email" type="email" inputmode="email"
            autocomplete="email" placeholder="name@nanshan.edu.cn" value="${esc(state.email)}" />`,
        })}
        ${fieldHTML({
          label: '证明材料',
          required: true,
          hint: '学生证或录取通知书照片（演示环境只记录文件名）',
          error: state.errors.material,
          control: `
            <input type="file" id="verify-file" accept="image/*" hidden />
            <button type="button" class="mcc-verify__file" id="verify-file-btn">
              ${icon('camera', 18)}
              <span class="mcc-ellipsis" id="verify-file-name">${esc(state.material || '选择学生证 / 录取通知书照片')}</span>
            </button>`,
        })}
        <label class="mcc-field mcc-verify__note-field">
          <span class="mcc-field__label">补充说明（选填）</span>
          <textarea class="mcc-textarea" id="verify-note" rows="2" maxlength="120"
            placeholder="例如：证件反光，需要重拍会再提交">${esc(state.note)}</textarea>
        </label>
        <button type="submit" class="mcc-btn mcc-btn--primary mcc-btn--block mcc-verify__submit" id="verify-submit"
          ${state.submitting ? 'disabled' : ''}>
          ${state.submitting ? '提交中…' : '提交认证'}
        </button>
      </form>
      <p class="mcc-verify__privacy">${icon('lock', 13)}认证信息仅用于同校身份核验，展示时姓名与学号均会打码</p>
    </div>`;
}

function pendingView(v) {
  return `
    ${topBar({ title: '学生认证', fallback: '/me' })}
    <div class="mcc-container mcc-verify__body">
      <div class="mcc-verify__status mcc-verify__status--pending">
        <div class="mcc-verify__status-ico">${icon('clock', 30)}</div>
        <h2>认证审核中</h2>
        <p class="mcc-verify__status-desc">已收到你的材料，通常 1 个工作日内完成审核</p>
        <ul class="mcc-verify__status-list">
          <li><span>校园邮箱</span><strong>${esc(v.email || '')}</strong></li>
          <li><span>证明材料</span><strong>${esc(v.material || '')}</strong></li>
          <li><span>提交时间</span><strong>${esc(fmtDateTime(v.submittedAt))}</strong></li>
        </ul>
        <a class="mcc-btn mcc-btn--ghost mcc-btn--block" href="#/">先去逛逛广场</a>
      </div>
    </div>`;
}

function verifiedView(me, v) {
  const validUntil = v.validUntil || me.validUntil || '';
  return `
    ${topBar({ title: '学生认证', fallback: '/me' })}
    <div class="mcc-container mcc-verify__body">
      <div class="mcc-verify__cert">
        <span class="mcc-verify__cert-ribbon">${icon('shield', 15)}VERIFIED</span>
        <div class="mcc-verify__cert-ico">${icon('checkCircle', 34)}</div>
        <h2>${esc(me.nickname || '同学')}</h2>
        <p class="mcc-verify__cert-sub">已完成同校学生认证</p>
        <ul class="mcc-verify__status-list mcc-verify__status-list--cert">
          <li><span>学校</span><strong>${esc(me.school || '')}</strong></li>
          <li><span>姓名</span><strong>${esc(me.realNameMasked || '已打码')}</strong></li>
          <li><span>学号</span><strong>${esc(me.studentNoMasked || '已打码')}</strong></li>
          ${v.email ? `<li><span>校园邮箱</span><strong>${esc(v.email)}</strong></li>` : ''}
          ${validUntil ? `<li><span>有效期至</span><strong>${esc(validUntil)}</strong></li>` : ''}
        </ul>
        <p class="mcc-verify__cert-note">每学年需复核一次，到期前我们会提醒你</p>
      </div>
    </div>`;
}

export default {
  async render({ el }) {
    if (typeof detach === 'function') detach();

    el.innerHTML = `${topBar({ title: '学生认证', fallback: '/me' })}
      <div class="mcc-container mcc-verify__body">${skeletonCards(2)}</div>`;

    let me = null;
    let verification = null;
    try {
      const data = await api.get('/api/v1/verification');
      me = data.me;
      verification = data.verification || {};
    } catch (err) {
      el.innerHTML = `${topBar({ title: '学生认证', fallback: '/me' })}
        <div class="mcc-container mcc-verify__body">${errorState(err?.message || '加载失败')}</div>`;
      return;
    }

    const status = me.verificationStatus || verification.status || 'none';

    if (status === 'verified') {
      el.innerHTML = verifiedView(me, verification);
      return;
    }
    if (status === 'pending') {
      el.innerHTML = pendingView(verification);
      return;
    }

    /* none / rejected → 表单 */
    const state = {
      email: verification.email || me.email || '',
      material: verification.material || '',
      note: '',
      errors: {},
      submitting: false,
    };
    const rejectedNote = status === 'rejected' ? '上次认证未通过，请检查邮箱与材料后重新提交' : '';

    el.innerHTML = formView(state, rejectedNote);

    const fileInput = el.querySelector('#verify-file');
    const fileBtn = el.querySelector('#verify-file-btn');
    const fileName = el.querySelector('#verify-file-name');
    fileBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) {
        state.material = file.name;
        fileName.textContent = file.name;
        fileBtn.classList.add('is-picked');
      }
    });

    const form = el.querySelector('#verify-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.submitting) return;
      const email = el.querySelector('#verify-email').value.trim();
      const note = el.querySelector('#verify-note').value.trim();
      const emailErr = !email
        ? '请填写校园邮箱'
        : !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.edu\.cn$/.test(email)
        ? '请使用学校提供的 .edu.cn 校园邮箱'
        : '';
      const materialErr = state.material ? '' : '请选择学生证或录取通知书照片';
      state.errors = { email: emailErr, material: materialErr };

      const emailWrap = el.querySelector('#verify-email').closest('.mcc-field');
      const materialWrap = fileBtn.closest('.mcc-field');
      const apply = (wrap, msg) => {
        wrap.classList.toggle('has-error', !!msg);
        let errEl = wrap.querySelector('.mcc-field__error');
        if (msg) {
          if (!errEl) {
            errEl = document.createElement('span');
            errEl.className = 'mcc-field__error';
            wrap.appendChild(errEl);
          }
          errEl.textContent = msg;
        } else if (errEl) errEl.remove();
      };
      apply(emailWrap, emailErr);
      apply(materialWrap, materialErr);
      if (emailErr || materialErr) {
        toast('请完善认证信息', 'error');
        return;
      }

      state.submitting = true;
      const btn = el.querySelector('#verify-submit');
      btn.disabled = true;
      btn.classList.add('is-loading');
      btn.textContent = '提交中…';
      try {
        await api.post('/api/v1/verification', { email, material: state.material, note });
        toast('认证材料已提交', 'success');
        // 刷新 store 中的 me（mock 已把状态切为 pending）
        try {
          const fresh = await api.get('/api/v1/me');
          if (fresh && fresh.me) store.set({ me: fresh.me });
        } catch (_) {}
        el.innerHTML = pendingView({ email, material: state.material, submittedAt: new Date().toISOString() });
      } catch (err) {
        handleApiError(err);
        state.submitting = false;
        btn.disabled = false;
        btn.classList.remove('is-loading');
        btn.textContent = '提交认证';
      }
    });

    detach = () => {};
  },

  unmount() {
    if (typeof detach === 'function') detach();
    detach = null;
  },
};
