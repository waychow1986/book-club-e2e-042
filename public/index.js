// 首页：下一场讨论、本月共读、其他月份（FR-001–FR-004、LF-001、LF-002）。
import { el, clear, api, siteHeader, weekday, monthLabel, periodTag, sessionCard, bookBlock, loadFailed } from '/common.js';

siteHeader('index');
const main = document.getElementById('main');

function hero(next) {
  if (!next) {
    return el(
      'section',
      { class: 'hero none', 'aria-labelledby': 'next-title' },
      el('h2', { id: 'next-title' }, '下一场讨论'),
      el('p', { class: 'none-title' }, '近期还没有安排线下讨论'),
      el('p', { class: 'muted' }, '组织者发布新场次后会显示在这里。'),
    );
  }
  let go;
  if (next.status === 'full') {
    const alt = next.alternative;
    go = [
      el('span', { class: 'btn disabled', 'aria-disabled': 'true' }, '已满'),
      el(
        'span',
        {},
        '这一场已报满，不设候补',
        alt ? ['，可以看看 ', el('a', { href: `/signup?session=${alt.id}` }, `${alt.date} ${alt.startTime} 那一场`)] : '。',
      ),
    ];
  } else {
    go = [el('a', { class: 'btn', href: `/signup?session=${next.id}` }, '立即报名'), el('a', { href: `/cancel?session=${next.id}` }, '取消我的报名')];
  }
  return el(
    'section',
    { class: 'hero', 'aria-labelledby': 'next-title' },
    el('h2', { id: 'next-title' }, '下一场讨论'),
    el('div', { class: 'when' }, `${next.date} ${next.startTime}–${next.endTime}`, el('span', { class: 'nowrap' }, `（${weekday(next.date)}）`)),
    el('div', { class: 'where' }, '📍 ', next.location),
    el('div', { class: 'bk' }, `共读《${next.bookTitle}》· ${next.bookAuthor} · ${monthLabel(next.month)}第 ${next.index} 场`),
    el('div', { class: 'go' }, go),
  );
}

function otherMonths(others) {
  if (!others.length) return null;
  return [
    el('h2', {}, '其他月份'),
    el(
      'div',
      { class: 'card' },
      el(
        'ul',
        { class: 'month-list' },
        others.slice(0, 6).map((m) =>
          el(
            'li',
            {},
            el('span', { class: 'ml' }, monthLabel(m.month)),
            el('span', { class: 'mb' }, `《${m.bookTitle}》 `, periodTag(m.period)),
            el('a', { href: `/month?m=${m.month}`, 'aria-label': `查看${monthLabel(m.month)}` }, '查看'),
          ),
        ),
      ),
      el('p', { class: 'links-inline' }, el('a', { href: '/months' }, '全部月份 →')),
    ),
  ];
}

async function load() {
  const r = await api('GET', '/api/home');
  if (!r.ok) return loadFailed(main, r.data);
  const { next, current, others, currentMonth } = r.data;
  const parts = [hero(next)];
  if (current) {
    parts.push(
      el('h1', {}, `${monthLabel(current.month)} 共读 `, periodTag('current')),
      el('div', { class: 'card' }, bookBlock(current)),
      el('h2', {}, `线下讨论（本月 ${current.sessions.length} 场）`),
      current.sessions.length
        ? el('div', { class: 'sessions' }, current.sessions.map(sessionCard))
        : el('div', { class: 'card empty' }, el('p', {}, '本月还没有安排线下讨论。')),
      el('p', { class: 'muted' }, '报名只需填写姓名和手机号，不用注册。讨论开始前可以用报名时的手机号自行取消。'),
    );
  } else {
    parts.push(
      el('h1', {}, `${monthLabel(currentMonth)} 共读`),
      el(
        'div',
        { class: 'card empty' },
        el('div', { class: 'icon', 'aria-hidden': 'true' }, '📚'),
        el('p', {}, el('strong', {}, '本月书目尚未发布')),
        el('p', { class: 'muted' }, others.length ? '组织者发布后会在这里显示。可以先看看其他月份。' : '组织者发布后会在这里显示。'),
      ),
    );
  }
  parts.push(otherMonths(others));
  clear(main, parts);
}

load();
