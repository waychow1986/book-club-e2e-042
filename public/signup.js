// 报名页（FR-010–FR-016、LF-004）：填写 / 有误 / 已报过 / 成功 / 已满 / 刚满 / 已截止。
import { el, clear, api, qs, siteHeader, sessionWhen, monthLabel, field, notice, FIELD_MESSAGES } from '/common.js';

siteHeader(null);
const main = document.getElementById('main');
const PHONE_RE = /^1[3-9][0-9]{9}$/;

function summary(s) {
  return el(
    'div',
    { class: 'card' },
    el('strong', {}, `《${s.bookTitle}》${monthLabel(s.month)} · 第 ${s.index} 场`),
    el('div', { class: 'muted' }, `${sessionWhen(s)} · ${s.location}`),
  );
}

const back = (s) => el('p', { class: 'back' }, el('a', { href: `/month?m=${s.month}` }, `← 返回${monthLabel(s.month)}`));

function siblingLinks(s) {
  const open = s.siblings.filter((x) => x.status === 'open');
  if (!open.length) return el('p', { class: 'muted' }, '本月暂时没有其他可报名的场次。');
  return [
    el('p', { class: 'muted' }, '可以看看本月的其他场次：'),
    el('p', { class: 'links-inline' }, open.map((x) => el('a', { href: `/signup?session=${x.id}` }, `第 ${x.index} 场 ${x.date} ${x.startTime}`))),
  ];
}

function renderFull(s, justNow) {
  clear(
    main,
    back(s),
    el('h1', {}, '报名线下讨论'),
    summary(s),
    notice(
      'bad',
      el('strong', {}, '这一场已经报满，不设候补'),
      '，不能再报名。',
      justNow ? el('p', {}, '最后的名额刚被报走，这次报名没有成功。') : null,
    ),
    siblingLinks(s),
  );
}

function renderEnded(s) {
  clear(main, back(s), el('h1', {}, '报名线下讨论'), summary(s), notice('bad', '这场讨论已经开始或已结束，报名已截止。'));
}

function renderOk(reg) {
  const s = reg.session;
  clear(
    main,
    el(
      'div',
      { class: 'card big-ok' },
      el('div', { class: 'icon', 'aria-hidden': 'true' }, '✅'),
      el('h1', {}, '报名成功'),
      el('p', { class: 'detail' }, el('strong', {}, reg.name), `，你已报名 ${monthLabel(s.month)}《${s.bookTitle}》第 ${s.index} 场`),
      el('p', { class: 'detail' }, sessionWhen(s), el('br'), s.location),
      el('p', { class: 'muted' }, `报名手机号：${reg.maskedPhone}`),
      el(
        'div',
        { class: 'notice info' },
        '不会发送短信或邮件，请自己记下时间地点。如果去不了，请在讨论开始前到“取消报名”页用这个手机号取消，把名额让给别人。',
      ),
      el('div', { class: 'actions' }, el('a', { class: 'btn ghost', href: '/' }, '返回首页'), el('a', { href: `/cancel?session=${s.id}` }, '取消这次报名')),
    ),
  );
  window.scrollTo(0, 0);
}

function renderForm(s) {
  const top = el('div', { id: 'top-msg' });
  const name = field({ label: '姓名', name: 'name', required: true, maxlength: 20, autocomplete: 'name', placeholder: '请填写真实姓名或常用称呼', hint: '1–20 个字' });
  const phone = field({
    label: '手机号',
    name: 'phone',
    type: 'tel',
    required: true,
    maxlength: 11,
    inputmode: 'numeric',
    autocomplete: 'tel',
    placeholder: '11 位手机号',
    hint: '用于组织者核对，以及你日后取消报名；只有组织者能看到',
  });
  const submit = el('button', { class: 'btn', type: 'submit' }, '提交报名');
  const form = el('form', { 'aria-label': '报名表', novalidate: true }, name.wrap, phone.wrap, submit);

  function showErrors(fields) {
    name.setError(fields.name && FIELD_MESSAGES[fields.name]);
    phone.setError(fields.phone && FIELD_MESSAGES[fields.phone]);
    const n = Object.keys(fields).length;
    clear(top, n ? notice('bad', `有 ${n} 处需要修改，报名没有提交成功。`) : null);
    if (fields.name) name.input.focus();
    else if (fields.phone) phone.input.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = { name: name.input.value.trim(), phone: phone.input.value.trim() };
    const fields = {};
    if (!v.name) fields.name = 'NAME_REQUIRED';
    else if ([...v.name].length > 20) fields.name = 'NAME_TOO_LONG';
    if (!v.phone) fields.phone = 'PHONE_REQUIRED';
    else if (!PHONE_RE.test(v.phone)) fields.phone = 'PHONE_INVALID';
    if (Object.keys(fields).length) return showErrors(fields);
    showErrors({});
    submit.disabled = true;
    submit.textContent = '提交中…';
    const r = await api('POST', `/api/sessions/${s.id}/registrations`, v);
    submit.disabled = false;
    submit.textContent = '提交报名';
    if (r.ok) return renderOk(r.data.registration);
    const code = r.data.code;
    if (code === 'VALIDATION_FAILED') return showErrors(r.data.fields || {});
    if (code === 'ALREADY_REGISTERED') {
      return clear(
        top,
        notice('warn', el('strong', {}, '该手机号已经报名过这一场'), '，不用重复报名，名单里只保留一条。如需更换姓名，请先取消再重新报名。'),
      );
    }
    if (code === 'SESSION_FULL') return renderFull(s, true);
    if (code === 'SESSION_STARTED') return renderEnded(s);
    clear(top, notice('bad', r.data.error));
  });

  clear(main, back(s), el('h1', {}, '报名线下讨论'), summary(s), top, el('div', { class: 'card' }, form));
}

async function load() {
  const id = qs('session') || '';
  const r = await api('GET', `/api/sessions/${encodeURIComponent(id)}`);
  if (!r.ok) {
    clear(
      main,
      el('h1', {}, '报名线下讨论'),
      notice('bad', r.status === 404 ? '这一场不存在或尚未发布。' : r.data.error),
      el('p', {}, el('a', { href: '/' }, '返回首页')),
    );
    return;
  }
  const s = r.data;
  if (s.status === 'ended') renderEnded(s);
  else if (s.status === 'full') renderFull(s, false);
  else renderForm(s);
}

load();
