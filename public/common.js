// 全站公用：DOM 构造（一律 textContent，不拼 HTML）、接口调用、页头、日期格式。

/** el('div', { class: 'card', onclick: fn }, child1, 'text', ...) */
export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c === undefined || c === null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(node, ...children) {
  node.replaceChildren();
  append(node, children);
  return node;
}

export const $ = (sel, root = document) => root.querySelector(sel);

/** 调用接口。返回 { ok, status, data }；网络错误时 status 为 0。 */
export async function api(method, url, body) {
  const init = { method, headers: { accept: 'application/json' }, credentials: 'same-origin' };
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, status: 0, data: { error: '网络连接失败，请检查网络后重试', code: 'NETWORK' } };
  }
  let data = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }
  if (!res.ok && !(data && data.code)) data = { error: '服务暂时不可用，请稍后再试', code: 'INTERNAL' };
  return { ok: res.ok, status: res.status, data };
}

export const qs = (name) => new URLSearchParams(location.search).get(name);

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export function weekday(date) {
  const [y, m, d] = date.split('-').map(Number);
  return WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** 场次时间：2026-12-13 14:00–16:30（周日） */
export function sessionWhen(s) {
  return `${s.date} ${s.startTime}–${s.endTime}（${weekday(s.date)}）`;
}

/** 带 +08:00 的 ISO 时间 → YYYY-MM-DD HH:mm（服务端已换算为北京时间） */
export function fmtIso(iso) {
  return iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '';
}

/** 2026-12 → 2026年12月 */
export function monthLabel(m) {
  const [y, mo] = m.split('-');
  return `${y}年${Number(mo)}月`;
}

export const PERIOD_TAG = { current: ['本月', 'tag cur'], upcoming: ['预告', 'tag blue'], past: ['往期', 'tag gray'] };
export function periodTag(p) {
  const [t, c] = PERIOD_TAG[p];
  return el('span', { class: c }, t);
}

export const STATUS_TAG = { open: ['可报名', 'tag green'], full: ['已满', 'tag red'], ended: ['已结束', 'tag gray'] };
export function statusTag(st) {
  const [t, c] = STATUS_TAG[st];
  return el('span', { class: c }, t);
}

function navLinks(items, active) {
  return items.map(([href, text, key]) =>
    el('a', { href, class: key === active ? 'on' : null, 'aria-current': key === active ? 'page' : null }, text),
  );
}

/** 访客页头。active：index / months / cancel */
export function siteHeader(active) {
  const header = el(
    'header',
    { class: 'site' },
    el(
      'div',
      { class: 'in' },
      el('a', { class: 'logo', href: '/' }, '📖 共读社'),
      el(
        'nav',
        { 'aria-label': '网站导航' },
        navLinks(
          [
            ['/', '本月共读', 'index'],
            ['/months', '全部月份', 'months'],
            ['/cancel', '取消报名', 'cancel'],
          ],
          active,
        ),
        el('a', { href: '/admin/login', class: 'nav-right' }, '组织者登录'),
      ),
    ),
  );
  document.body.prepend(header);
  if (!document.querySelector('footer')) document.body.append(el('footer', {}, '共读社 · 每月一本书，线下见'));
}

export const FIELD_MESSAGES = {
  NAME_REQUIRED: '请填写姓名',
  NAME_TOO_LONG: '姓名最多 20 个字',
  PHONE_REQUIRED: '请填写手机号',
  PHONE_INVALID: '请填写有效的 11 位手机号码',
  REQUIRED: '必填',
  TOO_LONG: '内容太长',
  INVALID_FORMAT: '格式不正确',
  END_BEFORE_START: '结束时间须晚于开始时间',
  CAPACITY_RANGE: '人数上限须为 1–200 的整数',
  SESSIONS_REQUIRED: '至少添加一场',
};

/**
 * 一个带说明的输入项。返回 { wrap, input, setError(msg) }。
 * opts：label、name、type、required、hint、maxlength、inputmode、autocomplete、value、placeholder
 */
export function field(opts) {
  const id = opts.id || `f-${opts.name}-${Math.random().toString(36).slice(2, 8)}`;
  const errId = `${id}-err`;
  const hintId = opts.hint ? `${id}-hint` : null;
  const input = el(opts.tag || 'input', {
    id,
    name: opts.name,
    type: opts.tag ? null : opts.type || 'text',
    maxlength: opts.maxlength,
    inputmode: opts.inputmode,
    autocomplete: opts.autocomplete,
    placeholder: opts.placeholder,
    min: opts.min,
    max: opts.max,
    step: opts.step,
    disabled: opts.disabled,
    'aria-required': opts.required ? 'true' : null,
    'aria-describedby': [errId, hintId].filter(Boolean).join(' '),
  });
  if (opts.value !== undefined && opts.value !== null) input.value = opts.value;
  const err = el('div', { class: 'errmsg', id: errId });
  const wrap = el(
    'div',
    { class: 'field' + (opts.wide ? ' wide' : '') },
    el('label', { for: id }, opts.label, opts.required ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    input,
    err,
    opts.hint ? el('div', { class: 'hint', id: hintId }, opts.hint) : null,
  );
  const setError = (msg) => {
    err.textContent = msg || '';
    wrap.classList.toggle('err', Boolean(msg));
    if (msg) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  return { wrap, input, setError };
}

/** 页面级提示（role=alert / status）。kind：ok / warn / bad / info */
export function notice(kind, ...children) {
  return el('div', { class: `notice ${kind}`, role: kind === 'bad' || kind === 'warn' ? 'alert' : 'status' }, children);
}

export function loadFailed(main, data) {
  clear(main, notice('bad', (data && data.error) || '加载失败，请刷新重试'));
}

/** 场次卡片（访客）：article “第 N 场”。 */
export function sessionCard(s) {
  const titleId = `s-${s.id}-title`;
  let actions;
  if (s.status === 'ended') {
    actions = [el('span', { class: 'muted' }, '讨论已开始或已结束，报名和取消均已截止')];
  } else if (s.status === 'full') {
    actions = [
      el('span', { class: 'btn disabled', 'aria-disabled': 'true' }, '已满'),
      el('span', { class: 'muted' }, '名额已报满，不设候补'),
      el('a', { href: `/cancel?session=${s.id}` }, '取消我的报名'),
    ];
  } else {
    actions = [el('a', { class: 'btn', href: `/signup?session=${s.id}` }, '报名'), el('a', { href: `/cancel?session=${s.id}` }, '取消我的报名')];
  }
  return el(
    'article',
    { class: 'card session', 'aria-labelledby': titleId },
    el('h3', {}, el('span', { class: 'nm', id: titleId }, `第 ${s.index} 场`), statusTag(s.status)),
    el('div', { class: 'row' }, el('b', {}, '时间'), sessionWhen(s)),
    el('div', { class: 'row' }, el('b', {}, '地点'), s.location),
    el('div', { class: 'actions' }, actions),
  );
}

/** 书目块：装饰封面（只有书名文字）+ 书名标题 + 作者。 */
export function bookBlock(m, level = 'h2') {
  return el(
    'div',
    { class: 'book' },
    el('div', { class: 'cover', 'aria-hidden': 'true' }, m.bookTitle),
    el('div', {}, el(level, { class: 'title' }, `《${m.bookTitle}》`), el('p', { class: 'author' }, `${m.bookAuthor} 著`)),
  );
}
