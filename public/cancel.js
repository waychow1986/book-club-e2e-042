// 取消报名页（FR-017–FR-020、LF-005）。报过与没报过名，确认弹窗与结果页完全相同。
import { el, clear, api, qs, siteHeader, sessionWhen, monthLabel, field, notice, FIELD_MESSAGES } from '/common.js';

siteHeader('cancel');
const main = document.getElementById('main');
const PHONE_RE = /^1[3-9][0-9]{9}$/;
const maskPhone = (p) => p.slice(0, 3) + '****' + p.slice(7);

const label = (s) => `${monthLabel(s.month)}《${s.bookTitle}》第 ${s.index} 场 · ${sessionWhen(s)}`;

function renderDone(res) {
  const s = res.session;
  clear(
    main,
    el(
      'div',
      { class: 'card big-ok' },
      el('div', { class: 'icon', 'aria-hidden': 'true' }, '☑️'),
      el('h1', {}, '已处理取消申请'),
      el('p', { class: 'detail' }, '如果你用这个手机号报过这一场，已经为你取消。'),
      el('p', { class: 'detail' }, `《${s.bookTitle}》第 ${s.index} 场`, el('br'), sessionWhen(s), el('br'), s.location),
      el('p', { class: 'muted' }, `手机号 ${res.maskedPhone}`),
      el('p', { class: 'muted' }, '讨论开始前如改变主意，可以重新报名（有名额时）。'),
      el('div', { class: 'actions' }, el('a', { class: 'btn ghost', href: '/' }, '返回首页')),
    ),
  );
  window.scrollTo(0, 0);
}

function confirmDialog(s, phone, onConfirm) {
  const dlg = el(
    'dialog',
    { class: 'modal', 'aria-labelledby': 'confirm-title', 'aria-describedby': 'confirm-body' },
    el('h2', { id: 'confirm-title' }, '确定取消报名吗？'),
    el(
      'div',
      { id: 'confirm-body' },
      el('p', {}, label(s)),
      el('p', { class: 'muted' }, `手机号 ${maskPhone(phone)}。取消后名额会让给别人；如果这一场报满了，可能无法再报回来。`),
    ),
    el(
      'div',
      { class: 'actions' },
      el('button', { class: 'btn ghost', type: 'button', onclick: () => dlg.close() }, '再想想'),
      el(
        'button',
        {
          class: 'btn danger',
          type: 'button',
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            await onConfirm();
            dlg.close();
          },
        },
        '确定取消',
      ),
    ),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function renderForm(sessions, preselect, startedMsg) {
  const top = el('div', { id: 'top-msg' }, startedMsg ? notice('bad', startedMsg) : null);
  if (!sessions.length) {
    clear(
      main,
      el('h1', {}, '取消报名'),
      top,
      el('div', { class: 'card empty' }, el('p', {}, '目前没有可以取消的场次。'), el('p', { class: 'muted' }, '只能取消还没开始的场次。')),
    );
    return;
  }
  const sel = field({ tag: 'select', label: '要取消哪一场', name: 'session', required: true, hint: '只列出还没开始的场次' });
  sel.input.append(el('option', { value: '' }, '请选择场次'), ...sessions.map((s) => el('option', { value: String(s.id) }, label(s))));
  if (preselect && sessions.some((s) => String(s.id) === preselect)) sel.input.value = preselect;
  const phone = field({ label: '报名时填写的手机号', name: 'phone', type: 'tel', required: true, maxlength: 11, inputmode: 'numeric', autocomplete: 'tel', placeholder: '11 位手机号' });
  const form = el('form', { 'aria-label': '取消报名', novalidate: true }, sel.wrap, phone.wrap, el('button', { class: 'btn danger', type: 'submit' }, '取消报名'));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = sessions.find((x) => String(x.id) === sel.input.value);
    const p = phone.input.value.trim();
    sel.setError(s ? '' : '请选择场次');
    const pe = !p ? 'PHONE_REQUIRED' : PHONE_RE.test(p) ? null : 'PHONE_INVALID';
    phone.setError(pe && FIELD_MESSAGES[pe]);
    if (!s || pe) {
      (s ? phone.input : sel.input).focus();
      return;
    }
    clear(top);
    confirmDialog(s, p, async () => {
      const r = await api('POST', `/api/sessions/${s.id}/cancellations`, { phone: p });
      if (r.ok) return renderDone(r.data);
      if (r.data.code === 'VALIDATION_FAILED') return phone.setError(FIELD_MESSAGES[r.data.fields.phone]);
      clear(top, notice('bad', r.data.error));
    });
  });

  clear(
    main,
    el('h1', {}, '取消报名'),
    el('p', { class: 'muted' }, '输入报名时填写的手机号即可取消，讨论开始后不能再取消。'),
    top,
    el('div', { class: 'card' }, form),
  );
}

async function load() {
  const pre = qs('session');
  const r = await api('GET', '/api/cancellable-sessions');
  if (!r.ok) return clear(main, notice('bad', r.data.error));
  const { sessions } = r.data;
  let startedMsg = null;
  if (pre && !sessions.some((s) => String(s.id) === pre)) {
    const one = await api('GET', `/api/sessions/${encodeURIComponent(pre)}`);
    if (one.ok && one.data.status === 'ended') {
      startedMsg = `${label(one.data)}：这场讨论已经开始，不能再取消报名。`;
    }
  }
  renderForm(sessions, pre, startedMsg);
}

load();
