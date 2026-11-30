// 名单与到场（FR-030–FR-034、LF-006）。
import { el, clear, qs, notice, field, monthLabel, sessionWhen, fmtIso, FIELD_MESSAGES } from '/common.js';
import { requireOrganizer, adminApi } from '/admin/admin-common.js';

const main = document.getElementById('main');
const id = qs('id') || '';

let data; // { session, stats, entries }
let tab = 'all';
let kw = '';
let toastTimer;
const live = el('div', { class: 'toast-zone', role: 'status', 'aria-live': 'polite' });
document.body.append(live);

function toast(text) {
  clear(live, el('div', { class: 'toast' }, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => clear(live), 2500);
}

const isAttended = (e) => e.kind === 'walkin' || e.attended;

function counts() {
  const regs = data.entries.filter((e) => e.kind === 'registration');
  const att = data.entries.filter(isAttended).length;
  return { all: data.entries.length, att, absent: regs.filter((e) => !e.attended).length };
}

function visible() {
  return data.entries.filter((e) => {
    if (tab === 'att' && !isAttended(e)) return false;
    if (tab === 'absent' && (e.kind === 'walkin' || e.attended)) return false;
    if (kw && !e.name.includes(kw) && !(e.phone || '').includes(kw)) return false;
    return true;
  });
}

function statBox(testid, n, label) {
  return el('div', { class: 'stat', 'data-testid': testid }, el('div', { class: 'n' }, n), el('div', { class: 'l' }, label));
}

function statsRegion() {
  const s = data.stats;
  return el(
    'section',
    { class: 'stats', 'aria-label': '到场统计' },
    statBox('stat-registration', `${s.registrationCount} / ${s.capacity}`, '报名 / 人数上限' + (s.registrationCount >= s.capacity ? ' · 已满' : '')),
    statBox('stat-attended', s.attendedCount, '到场人数'),
    statBox('stat-attended-registered', s.attendedRegisteredCount, '其中报名到场'),
    statBox('stat-walkin', s.walkinCount, '其中未报名到场'),
    statBox('stat-no-show', s.noShowCount, '报了名没来'),
  );
}

async function toggle(entry, checkbox) {
  checkbox.disabled = true;
  const r = await adminApi('PUT', `/api/admin/registrations/${entry.id}/attendance`, { attended: checkbox.checked });
  if (r.ok) {
    Object.assign(entry, r.data.entry);
    data.stats = r.data.stats;
    renderAll();
    toast((entry.attended ? '已记为到场：' : '已取消到场：') + entry.name);
    return;
  }
  checkbox.checked = !checkbox.checked;
  checkbox.disabled = false;
  if (r.data.code === 'REGISTRATION_NOT_FOUND') {
    await reload();
    toast('这条报名已被报名者取消，名单已刷新');
  } else toast(r.data.error);
}

function confirmDelete(entry) {
  const dlg = el(
    'dialog',
    { class: 'modal', 'aria-labelledby': 'del-title' },
    el('h2', { id: 'del-title' }, '删除这条补记吗？'),
    el('p', {}, `将删除补记的“${entry.name}”，删除后不再计入到场人数。`),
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
            const r = await adminApi('DELETE', `/api/admin/walkins/${entry.id}`);
            dlg.close();
            if (r.ok || r.data.code === 'WALKIN_NOT_FOUND') {
              data.entries = data.entries.filter((x) => !(x.kind === 'walkin' && x.id === entry.id));
              if (r.ok) data.stats = r.data.stats;
              else await reload();
              renderAll();
              toast('已删除补记：' + entry.name);
            } else toast(r.data.error);
          },
        },
        '确定删除',
      ),
    ),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function row(e, i) {
  const walkin = e.kind === 'walkin';
  const status = walkin
    ? el('span', { class: 'tag orange' }, '未报名到场')
    : e.attended
      ? el('span', { class: 'tag green' }, '已到场')
      : el('span', { class: 'tag gray' }, '未到场');
  const check = walkin
    ? el('span', { class: 'muted', title: '补记的人默认到场' }, '—')
    : el('input', { type: 'checkbox', checked: e.attended, 'aria-label': `${e.name} 到场`, onchange: (ev) => toggle(e, ev.currentTarget) });
  return el(
    'tr',
    { class: walkin ? 'walkin' : e.attended ? '' : 'absent' },
    el('td', {}, check),
    el('td', {}, i + 1),
    el('td', {}, e.name),
    el('td', {}, e.phone || el('span', { class: 'muted' }, '未填')),
    el('td', {}, walkin ? `补记 ${fmtIso(e.recordedAt)}` : fmtIso(e.registeredAt)),
    el('td', {}, status),
    el('td', {}, walkin ? el('button', { type: 'button', class: 'linkish', onclick: () => confirmDelete(e) }, '删除') : null),
  );
}

let panel;
function tableView() {
  if (!data.entries.length) {
    return el(
      'div',
      { class: 'empty' },
      el('div', { class: 'icon', 'aria-hidden': 'true' }, '📝'),
      el('p', {}, el('strong', {}, '这一场还没有人报名')),
      el('p', { class: 'muted' }, '有人报名后会出现在这里。讨论当天没报名直接来的人，可以用下面的“补记到场”记下。'),
    );
  }
  const rows = visible();
  if (!rows.length) {
    const text = kw ? `没有找到包含“${kw}”的人` : tab === 'absent' ? '报名的人都到场了 🎉' : '还没有勾选任何人到场';
    return el('div', { class: 'empty' }, text);
  }
  return el(
    'table',
    { 'aria-label': '报名名单' },
    el('thead', {}, el('tr', {}, ['到场', '#', '姓名', '手机号', '报名时间', '状态', ''].map((t) => el('th', { scope: 'col' }, t)))),
    el('tbody', {}, rows.map(row)),
  );
}

function renderTable() {
  clear(panel, tableView());
}

let statsHolder;
let tabsHolder;
function renderTabs() {
  const c = counts();
  const defs = [
    ['all', '全部', c.all],
    ['att', '到场名单', c.att],
    ['absent', '报了名没来', c.absent],
  ];
  const tabs = defs.map(([k, label, n]) =>
    el(
      'button',
      {
        type: 'button',
        role: 'tab',
        id: `tab-${k}`,
        'aria-selected': tab === k ? 'true' : 'false',
        'aria-controls': 'roster-panel',
        tabindex: tab === k ? '0' : '-1',
        onclick: () => {
          tab = k;
          renderAll();
          document.getElementById(`tab-${k}`).focus();
        },
        onkeydown: (ev) => {
          const i = defs.findIndex((d) => d[0] === tab);
          const j = ev.key === 'ArrowRight' ? (i + 1) % 3 : ev.key === 'ArrowLeft' ? (i + 2) % 3 : -1;
          if (j < 0) return;
          ev.preventDefault();
          tab = defs[j][0];
          renderAll();
          document.getElementById(`tab-${tab}`).focus();
        },
      },
      `${label}（${n}）`,
    ),
  );
  clear(tabsHolder, tabs);
  panel.setAttribute('aria-labelledby', `tab-${tab}`);
}

function renderAll() {
  clear(statsHolder, statsRegion());
  renderTabs();
  renderTable();
}

function walkinForm() {
  const name = field({ label: '姓名', name: 'walkin-name', required: true, maxlength: 20 });
  const phone = field({ label: '手机号（选填）', name: 'walkin-phone', type: 'tel', maxlength: 11, inputmode: 'numeric' });
  const btn = el('button', { class: 'btn', type: 'submit' }, '补记到场');
  const form = el(
    'form',
    { class: 'walkin-form', 'aria-label': '补记到场', novalidate: true },
    name.wrap,
    phone.wrap,
    el('div', { class: 'field' }, el('span', { class: 'spacer', 'aria-hidden': 'true' }), btn),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = { name: name.input.value.trim(), phone: phone.input.value.trim() };
    const fields = {};
    if (!v.name) fields.name = 'NAME_REQUIRED';
    else if ([...v.name].length > 20) fields.name = 'NAME_TOO_LONG';
    if (v.phone && !/^1[3-9][0-9]{9}$/.test(v.phone)) fields.phone = 'PHONE_INVALID';
    const apply = (f) => {
      name.setError(f.name && FIELD_MESSAGES[f.name]);
      phone.setError(f.phone && FIELD_MESSAGES[f.phone]);
      if (f.name) name.input.focus();
      else if (f.phone) phone.input.focus();
    };
    apply(fields);
    if (Object.keys(fields).length) return;
    btn.disabled = true;
    const r = await adminApi('POST', `/api/admin/sessions/${data.session.id}/walkins`, v);
    btn.disabled = false;
    if (r.ok) {
      data.entries.push(r.data.entry);
      data.stats = r.data.stats;
      name.input.value = '';
      phone.input.value = '';
      renderAll();
      toast('已补记到场：' + r.data.entry.name);
      return;
    }
    if (r.data.code === 'VALIDATION_FAILED') return apply(r.data.fields || {});
    toast(r.data.error);
  });
  return form;
}

async function reload() {
  const r = await adminApi('GET', `/api/admin/sessions/${encodeURIComponent(id)}/roster`);
  if (r.ok) data = r.data;
  return r;
}

async function load() {
  await requireOrganizer('admin');
  const r = await reload();
  if (!r.ok) {
    clear(main, el('p', { class: 'back' }, el('a', { href: '/admin' }, '← 场次与报名')), notice('bad', r.data.error));
    return;
  }
  const s = data.session;
  document.title = `组织者后台 · ${monthLabel(s.month)}第 ${s.index} 场名单`;
  statsHolder = el('div');
  tabsHolder = el('div', { class: 'tabs', role: 'tablist', 'aria-label': '查看方式' });
  panel = el('div', { class: 'table-wrap', role: 'tabpanel', id: 'roster-panel', tabindex: '0' });
  const search = el('input', { type: 'search', 'aria-label': '按姓名或手机号查找', placeholder: '按姓名或手机号查找' });
  search.addEventListener('input', () => {
    kw = search.value.trim();
    renderTable();
  });
  clear(
    main,
    el('p', { class: 'back' }, el('a', { href: '/admin' }, '← 场次与报名')),
    el('h1', {}, `${monthLabel(s.month)}《${s.bookTitle}》第 ${s.index} 场`),
    el('p', { class: 'muted' }, `${sessionWhen(s)} · ${s.location} · `, el('a', { href: `/admin/month?m=${s.month}` }, '修改场次')),
    statsHolder,
    el(
      'div',
      { class: 'notice info' },
      '讨论当天对着名单勾选到场即可，勾选会自动保存，可以随时勾选或取消勾选。报名名单和手机号只有组织者能看到。',
    ),
    el('div', { class: 'roster-tools' }, tabsHolder, search),
    panel,
    el('h2', {}, '补记到场（没报名直接来的人）'),
    el('div', { class: 'card' }, walkinForm(), el('p', { class: 'hint' }, '补记的人标为“未报名到场”，计入到场人数，不占报名名额。')),
  );
  renderAll();
}

load();
