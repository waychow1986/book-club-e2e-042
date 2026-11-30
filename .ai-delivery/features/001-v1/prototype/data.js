/* 原型写死的示例数据（不连后端）。原型假定“今天”是 2026年12月5日（周六）。 */
var TODAY_LABEL = '2026年12月5日（周六）';
var CURRENT_MONTH = '2026-12';

var MONTHS = [
  { id: '2027-01', label: '2027年1月', book: '人类简史', author: '尤瓦尔·赫拉利', intro: '从认知革命、农业革命到科学革命，重新看人类走过的路。', status: 'published', sessions: ['jan1'] },
  { id: '2026-12', label: '2026年12月', book: '额尔古纳河右岸', author: '迟子建', intro: '一位鄂温克族老人讲述百年间部族的生息与变迁。', status: 'published', sessions: ['s1', 's2'] },
  { id: '2026-11', label: '2026年11月', book: '百年孤独', author: '加西亚·马尔克斯', intro: '布恩迪亚家族七代人的传奇与马孔多小镇的兴衰。', status: 'published', sessions: ['nov1'] },
  { id: '2026-10', label: '2026年10月', book: '活着', author: '余华', intro: '福贵一生的起落，讲人如何承受命运。', status: 'published', sessions: ['oct1'] },
  { id: '2027-02', label: '2027年2月', book: '（草稿）待定书目', author: '—', intro: '', status: 'draft', sessions: [] }
];

/* phase: open 可报名 / full 已满 / closed 已开始或已结束（报名截止） */
var SESSIONS = {
  s1:   { id: 's1', month: '2026-12', name: '第 1 场', date: '2026年12月13日', week: '周日', time: '14:00–16:30', place: '城市书房 二楼活动室（文化路 88 号）', cap: 20, phase: 'open' },
  s2:   { id: 's2', month: '2026-12', name: '第 2 场', date: '2026年12月27日', week: '周日', time: '19:00–21:00', place: '半山咖啡 后院包间（青年路 12 号）', cap: 15, phase: 'full' },
  jan1: { id: 'jan1', month: '2027-01', name: '第 1 场', date: '2027年1月17日', week: '周日', time: '14:00–17:00', place: '市图书馆 3 楼报告厅', cap: 60, phase: 'open' },
  nov1: { id: 'nov1', month: '2026-11', name: '第 1 场', date: '2026年11月22日', week: '周日', time: '14:00–16:30', place: '城市书房 二楼活动室（文化路 88 号）', cap: 20, phase: 'closed' },
  oct1: { id: 'oct1', month: '2026-10', name: '第 1 场', date: '2026年10月25日', week: '周日', time: '14:00–16:30', place: '城市书房 二楼活动室（文化路 88 号）', cap: 20, phase: 'closed' }
};

/* 生成写死的示例报名名单（姓名、手机号均为虚构） */
var SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈'.split('');
var GIVEN = ['子涵','雨桐','浩然','思远','欣怡','一鸣','佳琪','俊杰','晓雯','明轩','诗雨','宇航','梦洁','天佑','若曦','嘉懿','书瑶','文博','可馨','志强'];
function makePeople(n, seed, attendedCount) {
  var list = [];
  for (var i = 0; i < n; i++) {
    var k = (i * 7 + seed * 3) % SURNAMES.length;
    var g = (i * 3 + seed) % GIVEN.length;
    var tail = String(10000000 + ((i + 1) * 7919 + seed * 104729) % 90000000).slice(-8);
    var prefix = ['138', '139', '186', '150', '177', '135'][(i + seed) % 6];
    var day = 1 + Math.floor(i / 4);
    list.push({
      name: SURNAMES[k] + GIVEN[g],
      phone: prefix + tail,
      at: '11月' + Math.min(day, 30) + '日 ' + String(8 + (i % 12)).padStart(2, '0') + ':' + String((i * 13) % 60).padStart(2, '0'),
      attended: i < (attendedCount || 0) && i % 5 !== 3,
      walkin: false
    });
  }
  return list;
}
var REGISTRATIONS = {
  s1: makePeople(12, 1, 0),
  s2: makePeople(15, 2, 0),
  jan1: makePeople(52, 3, 0),
  nov1: makePeople(18, 4, 18).concat([
    { name: '郑小满', phone: '', at: '当天补记', attended: true, walkin: true },
    { name: '欧阳青', phone: '13700001111', at: '当天补记', attended: true, walkin: true }
  ]),
  oct1: makePeople(16, 5, 16),
  empty: []
};
/* 示例：已在 s1 报过名的手机号，用于演示“该手机号已报名” */
var DEMO_REGISTERED_PHONE = REGISTRATIONS.s1[0].phone;

function regCount(sid) { return (REGISTRATIONS[sid] || []).filter(function (p) { return !p.walkin; }).length; }
function monthById(id) { return MONTHS.filter(function (m) { return m.id === id; })[0]; }
function qs(name) { var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search); return m ? decodeURIComponent(m[1]) : null; }
function maskPhone(p) { return p ? p.slice(0, 3) + '****' + p.slice(7) : ''; }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rule(id) { return ' <a class="tbd" href="rules.html#' + id + '" title="待定规则，点击查看">待定 ' + id + '</a>'; }
