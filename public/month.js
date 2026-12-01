// 月份详情（FR-005、LF-003）。
import { el, clear, api, qs, siteHeader, monthLabel, periodTag, sessionCard, bookBlock, loadFailed } from '/common.js';

siteHeader('months');
const main = document.getElementById('main');

async function load() {
  const m = qs('m') || '';
  const r = await api('GET', `/api/months/${encodeURIComponent(m)}`);
  if (r.status === 404 || (!r.ok && !m)) {
    clear(
      main,
      el('p', { class: 'back' }, el('a', { href: '/months' }, '← 全部月份')),
      el('h1', {}, '月份详情'),
      el('div', { class: 'card empty' }, el('p', {}, el('strong', {}, '这个月份不存在或尚未发布')), el('p', {}, el('a', { href: '/' }, '返回首页'))),
    );
    return;
  }
  if (!r.ok) return loadFailed(main, r.data);
  const d = r.data;
  document.title = `共读社 · ${monthLabel(d.month)}《${d.bookTitle}》`;
  clear(
    main,
    el('p', { class: 'back' }, el('a', { href: '/months' }, '← 全部月份')),
    el('h1', {}, `${monthLabel(d.month)} 共读 `, periodTag(d.period)),
    el('div', { class: 'card' }, bookBlock(d)),
    el('h2', {}, `线下讨论（${d.sessions.length} 场）`),
    d.sessions.length
      ? el('div', { class: 'sessions' }, d.sessions.map(sessionCard))
      : el('div', { class: 'card empty' }, el('p', {}, '这个月还没有安排线下讨论。')),
  );
}

load();
