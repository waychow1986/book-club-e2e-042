// 新增 / 编辑月份的书目与场次（FR-024–FR-028）。
import { el, clear, qs, notice, field, monthLabel, FIELD_MESSAGES } from '/common.js';
import { requireOrganizer, adminApi } from '/admin/admin-common.js';

const main = document.getElementById('main');
const isNew = qs('new') === '1';
const monthParam = qs('m');

const LIMITS = { bookTitle: 60, bookAuthor: 60, location: 100 };
const FIELD_LABEL = { month: '月份', bookTitle: '书名', bookAuthor: '作者', date: '日期', startTime: '开始时间', endTime: '结束时间', location: '地点', capacity: '人数上限' };

function message(key, code) {
  const last = key.split('.').pop();
  if (code === 'REQUIRED') return `请填写${FIELD_LABEL[last] || ''}`;
  if (code === 'TOO_LONG') return `${FIELD_LABEL[last] || ''}最多 ${LIMITS[last] || ''} 个字`;
  if (code === 'INVALID_FORMAT') return `${FIELD_LABEL[last] || ''}格式不正确`;
  return FIELD_MESSAGES[code] || '请检查这一项';
}

let state; // { month, status, bookTitle, bookAuthor, sessions: [{ id?, date, startTime, endTime, location, capacity, registrationCount, walkinCount }] }
let fieldsByKey = {};
let top;

function readForm() {
  const f = (k) => fieldsByKey[k].input.value;
  state.bookTitle = f('bookTitle');
  state.bookAuthor = f('bookAuthor');
  if (isNew) state.month = f('month');
  const checked = main.querySelector('input[name=status]:checked');
  state.status = checked ? checked.value : state.status;
  state.sessions.forEach((s, i) => {
    for (const k of ['date', 'startTime', 'endTime', 'location']) s[k] = f(`sessions.${i}.${k}`);
    s.capacityRaw = f(`sessions.${i}.capacity`);
  });
}

function capValue(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function lowCapText(s) {
  const cap = capValue(s.capacityRaw ?? s.capacity);
  if (!s.id || cap === null || !Number.isInteger(cap) || cap < 1 || cap >= s.registrationCount) return '';
  return `已有 ${s.registrationCount} 人报名，上限改为 ${cap} 后不再接受新报名，已有报名保留`;
}

function sessionBlock(s, i) {
  const p = `sessions.${i}.`;
  const mk = (k, opts) => {
    const fdef = field({ name: p + k, label: FIELD_LABEL[k], required: true, value: s[k] ?? '', ...opts });
    fieldsByKey[p + k] = fdef;
    return fdef.wrap;
  };
  const capField = field({ name: p + 'capacity', label: '人数上限', required: true, type: 'number', min: 1, max: 200, step: 1, inputmode: 'numeric', value: s.capacityRaw ?? s.capacity ?? '' });
  fieldsByKey[p + 'capacity'] = capField;
  const low = el('div', { class: 'low-cap', role: 'status' });
  const updateLow = () => {
    s.capacityRaw = capField.input.value;
    const t = lowCapText(s);
    clear(low, t ? el('div', { class: 'notice warn' }, t) : null);
  };
  capField.input.addEventListener('input', updateLow);

  let side;
  if (s.id && s.registrationCount > 0) side = el('span', { class: 'muted' }, `已有 ${s.registrationCount} 人报名，不能删除`);
  else if (s.id && s.walkinCount > 0) side = el('span', { class: 'muted' }, '已有到场记录，不能删除');
  else {
    side = el(
      'button',
      {
        type: 'button',
        class: 'linkish',
        onclick: () => {
          readForm();
          state.sessions.splice(i, 1);
          render();
        },
      },
      '删除',
    );
  }
  const block = el(
    'fieldset',
    { class: 'sess-edit' },
    el('legend', {}, `第 ${i + 1} 场`),
    el('div', { class: 'sess-head' }, side),
    el(
      'div',
      { class: 'grid' },
      mk('date', { placeholder: 'YYYY-MM-DD', maxlength: 10, inputmode: 'numeric', hint: '例：2026-12-13' }),
      mk('startTime', { placeholder: 'HH:mm', maxlength: 5, inputmode: 'numeric', hint: '24 小时制，例：14:00' }),
      mk('endTime', { placeholder: 'HH:mm', maxlength: 5, inputmode: 'numeric', hint: '例：16:30' }),
      capField.wrap,
      mk('location', { maxlength: 100, wide: true, placeholder: '例：城市书房 二楼活动室（文化路 88 号）' }),
    ),
    low,
  );
  updateLow();
  return block;
}

function render() {
  fieldsByKey = {};
  top = el('div', { id: 'top-msg' });
  const monthField = field({
    name: 'month',
    label: '月份',
    required: true,
    maxlength: 7,
    inputmode: 'numeric',
    value: state.month || '',
    disabled: !isNew,
    placeholder: 'YYYY-MM',
    hint: isNew ? '格式 YYYY-MM，例：2026-12；每个月只有一本共读书目' : '月份不能修改',
  });
  fieldsByKey.month = monthField;
  const title = field({ name: 'bookTitle', label: '书名', required: true, maxlength: 60, value: state.bookTitle });
  const author = field({ name: 'bookAuthor', label: '作者', required: true, maxlength: 60, value: state.bookAuthor });
  fieldsByKey.bookTitle = title;
  fieldsByKey.bookAuthor = author;
  const sessionsErr = el('div', { class: 'errmsg', id: 'sessions-err' });
  fieldsByKey.sessions = {
    input: { value: '', focus() {} },
    setError: (m) => {
      sessionsErr.textContent = m || '';
      sessionsErr.parentElement.classList.toggle('err', Boolean(m));
    },
  };

  const radio = (value, text, desc) => {
    const id = `st-${value}`;
    return el(
      'div',
      { class: 'radio-line' },
      el('input', { type: 'radio', name: 'status', id, value, checked: state.status === value }),
      el('label', { for: id }, text),
      el('span', { class: 'muted' }, desc),
    );
  };

  const form = el(
    'form',
    { novalidate: true },
    el('div', { class: 'card' }, el('h2', { class: 'in-card' }, '书目'), monthField.wrap, title.wrap, author.wrap, el('p', { class: 'hint' }, '书目只填书名和作者。')),
    el(
      'div',
      { class: 'card' },
      el('h2', { class: 'in-card' }, '线下讨论场次'),
      el('p', { class: 'muted' }, '一般每月一场，也可以添加多场；报名、上限和到场按场分别计算。'),
      el('div', { class: 'field' }, sessionsErr),
      state.sessions.map(sessionBlock),
      el(
        'button',
        {
          type: 'button',
          class: 'btn ghost small',
          onclick: () => {
            readForm();
            state.sessions.push({ date: '', startTime: '', endTime: '', location: '', capacity: null });
            render();
            const k = `sessions.${state.sessions.length - 1}.date`;
            fieldsByKey[k].input.focus();
          },
        },
        '添加一场',
      ),
    ),
    el(
      'div',
      { class: 'card' },
      el('h2', { class: 'in-card' }, '发布'),
      el('div', { role: 'radiogroup', 'aria-label': '发布状态' }, radio('published', '已发布', '：访客能看到并报名'), radio('draft', '草稿', '：只有组织者能看到')),
      el('p', { class: 'hint', role: 'note' }, '修改日期、时间、地点不会通知已报名的人（本网站不发短信或邮件），请自行告知。'),
    ),
    el('div', { class: 'form-actions' }, el('button', { class: 'btn', type: 'submit' }, '保存'), el('a', { class: 'btn ghost', href: '/admin' }, '取消')),
  );
  form.addEventListener('submit', save);
  clear(
    main,
    el('p', { class: 'back' }, el('a', { href: '/admin' }, '← 场次与报名')),
    el('h1', {}, isNew ? '新增月份' : `编辑 ${monthLabel(state.month)} 书目与场次`),
    top,
    form,
  );
}

function showFieldErrors(fields) {
  for (const [k, f] of Object.entries(fieldsByKey)) f.setError(fields[k] ? message(k, fields[k]) : '');
  const keys = Object.keys(fields);
  clear(top, notice('bad', `有 ${keys.length} 处需要修改，保存没有成功。`));
  const first = keys.map((k) => fieldsByKey[k]).find(Boolean);
  if (first) first.input.focus();
}

async function save(e) {
  e.preventDefault();
  readForm();
  const body = {
    bookTitle: state.bookTitle,
    bookAuthor: state.bookAuthor,
    status: state.status,
    sessions: state.sessions.map((s) => ({
      ...(s.id ? { id: s.id } : {}),
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      location: s.location,
      capacity: capValue(s.capacityRaw),
    })),
  };
  if (isNew) body.month = state.month;
  const btn = e.submitter || main.querySelector('button[type=submit]');
  btn.disabled = true;
  const r = isNew
    ? await adminApi('POST', '/api/admin/months', body)
    : await adminApi('PUT', `/api/admin/months/${encodeURIComponent(state.month)}`, body);
  btn.disabled = false;
  if (r.ok) return location.assign(`/admin?saved=${r.data.month}`);
  for (const f of Object.values(fieldsByKey)) f.setError('');
  if (r.data.code === 'VALIDATION_FAILED') return showFieldErrors(r.data.fields || {});
  clear(top, notice('bad', r.data.error));
  window.scrollTo(0, 0);
}

async function load() {
  await requireOrganizer('admin');
  if (isNew) {
    state = { month: '', status: 'draft', bookTitle: '', bookAuthor: '', sessions: [{ date: '', startTime: '', endTime: '', location: '', capacity: null }] };
    return render();
  }
  const r = await adminApi('GET', `/api/admin/months/${encodeURIComponent(monthParam || '')}`);
  if (!r.ok) {
    clear(main, el('p', { class: 'back' }, el('a', { href: '/admin' }, '← 场次与报名')), notice('bad', r.data.error));
    return;
  }
  const m = r.data;
  state = {
    month: m.month,
    status: m.status,
    bookTitle: m.bookTitle,
    bookAuthor: m.bookAuthor,
    sessions: m.sessions.map((s) => ({
      id: s.id,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      location: s.location,
      capacity: s.capacity,
      registrationCount: s.registrationCount,
      walkinCount: s.walkinCount,
    })),
  };
  render();
}

load();
