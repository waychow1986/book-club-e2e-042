// 后台总览：场次与报名（FR-029）。
import { el, clear, qs, notice, monthLabel, sessionWhen } from '/common.js';
import { requireOrganizer, adminApi } from '/admin/admin-common.js';

const main = document.getElementById('main');

function monthTag(m) {
  if (m.status === 'draft') return el('span', { class: 'tag orange' }, '草稿 · 访客看不到');
  if (m.period === 'current') return el('span', { class: 'tag cur' }, '本月');
  if (m.period === 'upcoming') return el('span', { class: 'tag blue' }, '已发布');
  return el('span', { class: 'tag gray' }, '往期');
}

function monthCard(m) {
  const hid = `m-${m.month}`;
  const head = el(
    'div',
    { class: 'head-row' },
    el(
      'div',
      {},
      el('h2', { id: hid, class: 'inline-title' }, monthLabel(m.month)),
      ` · 《${m.bookTitle}》${m.bookAuthor} `,
      monthTag(m),
    ),
    el('a', { class: 'btn ghost small', href: `/admin/month?m=${m.month}`, 'aria-label': `编辑${monthLabel(m.month)}` }, '编辑'),
  );
  const body = m.sessions.length
    ? el(
        'div',
        { class: 'admin-table' },
        el(
          'table',
          { 'aria-label': `${monthLabel(m.month)}场次` },
          el('thead', {}, el('tr', {}, ['场次', '日期时间', '地点', '报名 / 上限', '到场', ''].map((t) => el('th', { scope: 'col' }, t)))),
          el(
            'tbody',
            {},
            m.sessions.map((s) =>
              el(
                'tr',
                {},
                el('td', {}, `第 ${s.index} 场`),
                el('td', {}, sessionWhen(s)),
                el('td', {}, s.location),
                el('td', {}, `${s.registrationCount} / ${s.capacity}`, s.full ? [' ', el('span', { class: 'tag red' }, '已满')] : null),
                el('td', {}, s.started ? `${s.attendedCount} 人` : el('span', { class: 'muted' }, '未开始')),
                el('td', {}, el('a', { href: `/admin/session?id=${s.id}`, 'aria-label': `第 ${s.index} 场名单` }, '名单')),
              ),
            ),
          ),
        ),
      )
    : el('p', { class: 'muted' }, '还没有添加讨论场次。');
  return el('section', { class: 'card', 'aria-labelledby': hid }, head, body);
}

async function load() {
  await requireOrganizer('admin');
  const r = await adminApi('GET', '/api/admin/months');
  if (!r.ok) return clear(main, notice('bad', r.data.error));
  const { months } = r.data;
  const saved = qs('saved');
  const savedMonth = saved && months.find((m) => m.month === saved);
  const savedMsg = savedMonth
    ? notice(
        'ok',
        savedMonth.status === 'published'
          ? [`已保存 ${monthLabel(saved)} 的书目和场次，访客页面已显示最新内容。`, el('a', { href: `/month?m=${saved}` }, '去看看')]
          : `已保存 ${monthLabel(saved)} 的书目和场次（草稿，访客看不到）。`,
      )
    : null;
  if (!months.length) {
    clear(
      main,
      el('h1', {}, '场次与报名'),
      el(
        'div',
        { class: 'card empty' },
        el('div', { class: 'icon', 'aria-hidden': 'true' }, '🗓️'),
        el('p', {}, el('strong', {}, '还没有任何月份的书目')),
        el('p', { class: 'muted' }, '先新增一个月份，填写书目和线下讨论场次。'),
        el('p', {}, el('a', { class: 'btn', href: '/admin/month?new=1' }, '新增月份')),
      ),
    );
    return;
  }
  clear(
    main,
    savedMsg,
    el('div', { class: 'head-row' }, el('h1', {}, '场次与报名'), el('a', { class: 'btn', href: '/admin/month?new=1' }, '新增月份')),
    months.map(monthCard),
  );
}

load();
