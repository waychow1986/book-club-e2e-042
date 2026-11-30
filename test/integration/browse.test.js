// AC1、AC2：首页、全部月份、月份详情（FR-001–FR-009）。用测试时钟把“现在”拨到 2300 年以后自己的月份。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, req, login, createMonth, register, session } from './helpers.js';

let env;
let cookie;
before(async () => {
  env = await setup();
  cookie = await login(env.app);
});
after(() => env.close());

const get = (url, now) => req(env.app, 'GET', url, undefined, { now });

test('AC1 本月两场都显示；下一场是最近一场；访客对象没有人数与名额', async () => {
  await createMonth(env.app, cookie, {
    month: '2300-05',
    bookTitle: '活着',
    bookAuthor: '余华',
    sessions: [session('2300-05-27', '19:00', '21:00'), session('2300-05-13', '14:00', '16:30')],
  });
  const r = await get('/api/home', '2300-05-05T10:00:00+08:00');
  assert.equal(r.status, 200);
  assert.equal(r.body.currentMonth, '2300-05');
  assert.equal(r.body.current.bookTitle, '活着');
  assert.equal(r.body.current.bookAuthor, '余华');
  assert.equal(r.body.current.period, 'current');
  assert.deepEqual(
    r.body.current.sessions.map((s) => [s.index, s.date, s.startTime, s.endTime, s.status]),
    [
      [1, '2300-05-13', '14:00', '16:30', 'open'],
      [2, '2300-05-27', '19:00', '21:00', 'open'],
    ],
  );
  assert.equal(r.body.next.date, '2300-05-13');
  assert.equal(r.body.next.bookTitle, '活着');
  assert.equal(r.body.next.alternative, null);
  for (const w of ['capacity', 'registrationCount', 'phone', '"name"']) assert.ok(!r.raw.includes(w), w);
});

test('FR-001 下一场已满 → alternative 指向最早的可报名场次；全部开始后 next 为 null', async () => {
  const m = await createMonth(env.app, cookie, {
    month: '2310-03',
    sessions: [session('2310-03-10', '14:00', '16:00', { capacity: 1 }), session('2310-03-20')],
  });
  await register(env.app, m.sessions[0].id, '甲', '13800000001', { now: '2310-03-01T10:00:00+08:00' });
  const r = await get('/api/home', '2310-03-01T10:00:00+08:00');
  assert.equal(r.body.next.id, m.sessions[0].id);
  assert.equal(r.body.next.status, 'full');
  assert.equal(r.body.next.alternative.id, m.sessions[1].id);
  const none = await get('/api/home', '9999-12-31T23:59:00+08:00');
  assert.equal(none.body.next, null);
});

test('FR-003 本月未发布：current 为 null，下一场取下个月；草稿不出现', async () => {
  await createMonth(env.app, cookie, { month: '2320-01', status: 'draft', sessions: [session('2320-01-20')] });
  await createMonth(env.app, cookie, { month: '2320-02', bookTitle: '人类简史', sessions: [session('2320-02-15')] });
  const r = await get('/api/home', '2320-01-05T10:00:00+08:00');
  assert.equal(r.body.current, null);
  assert.equal(r.body.next.month, '2320-02');
  assert.ok(!r.body.others.some((m) => m.month === '2320-01'));
});

test('AC2 全部月份从新到旧，标记往期/预告；月份详情；草稿与不存在 → MONTH_NOT_FOUND', async () => {
  await createMonth(env.app, cookie, { month: '2330-01', bookTitle: '往期书', sessions: [session('2330-01-10')] });
  await createMonth(env.app, cookie, { month: '2330-03', bookTitle: '预告书', sessions: [session('2330-03-10'), session('2330-03-20')] });
  await createMonth(env.app, cookie, { month: '2330-04', status: 'draft', sessions: [session('2330-04-10')] });
  const now = '2330-02-10T10:00:00+08:00';
  const r = await get('/api/months', now);
  const ours = r.body.months.filter((m) => m.month.startsWith('2330-'));
  assert.deepEqual(
    ours.map((m) => [m.month, m.period, m.sessionCount]),
    [
      ['2330-03', 'upcoming', 2],
      ['2330-01', 'past', 1],
    ],
  );
  const months = r.body.months.map((m) => m.month);
  assert.deepEqual(months, [...months].sort().reverse());
  const past = await get('/api/months/2330-01', now);
  assert.equal(past.body.bookTitle, '往期书');
  assert.equal(past.body.sessions[0].status, 'ended');
  for (const url of ['/api/months/2330-04', '/api/months/2399-01', '/api/months/bad']) {
    const nf = await get(url, now);
    assert.equal(nf.status, 404);
    assert.deepEqual(nf.body, { error: '这个月份不存在或尚未发布', code: 'MONTH_NOT_FOUND' });
  }
  const draftSession = (await req(env.app, 'GET', '/api/admin/months/2330-04', undefined, { cookie })).body.sessions[0];
  assert.equal((await get(`/api/sessions/${draftSession.id}`, now)).body.code, 'SESSION_NOT_FOUND');
  const cs = await get('/api/cancellable-sessions', now);
  assert.ok(!cs.body.sessions.some((s) => s.id === draftSession.id));
});

test('未知接口 → 404 NOT_FOUND，键集合恰为 {error, code}', async () => {
  const r = await get('/api/nope');
  assert.equal(r.status, 404);
  assert.deepEqual(r.body, { error: '没有这个接口', code: 'NOT_FOUND' });
});
