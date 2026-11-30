// 全部月份（FR-004、LF-003）。
import { el, clear, api, siteHeader, monthLabel, periodTag, loadFailed } from '/common.js';

siteHeader('months');
const main = document.getElementById('main');

async function load() {
  const r = await api('GET', '/api/months');
  if (!r.ok) return loadFailed(main, r.data);
  const { months } = r.data;
  clear(
    main,
    el('h1', {}, '全部月份'),
    el('p', { class: 'muted' }, '按月份从新到旧排列；只显示组织者已发布的月份。'),
    months.length
      ? el(
          'div',
          { class: 'card' },
          el(
            'ul',
            { class: 'month-list', 'aria-label': '月份列表' },
            months.map((m) =>
              el(
                'li',
                {},
                el('span', { class: 'ml' }, monthLabel(m.month)),
                el(
                  'span',
                  { class: 'mb' },
                  `《${m.bookTitle}》 ${m.bookAuthor} `,
                  periodTag(m.period),
                  el('span', { class: 'muted' }, `${m.sessionCount} 场线下讨论`),
                ),
                el('a', { class: 'btn ghost small', href: `/month?m=${m.month}`, 'aria-label': `查看${monthLabel(m.month)}` }, '查看'),
              ),
            ),
          ),
        )
      : el('div', { class: 'card empty' }, el('div', { class: 'icon', 'aria-hidden': 'true' }, '📚'), el('p', {}, '还没有发布任何月份的书目。')),
  );
}

load();
