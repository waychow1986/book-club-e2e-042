// AC8–AC12：登录拦截、书目与场次维护、名单与到场、补记。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, req, login, createMonth, register, roster, session, keys, ORG_USER, ORG_PASS } from './helpers.js';

const NOW = '2400-01-05T10:00:00+08:00';
let env;
let cookie;
before(async () => {
  env = await setup();
  cookie = await login(env.app);
});
after(() => env.close());

let seq = 0;
const nextMonth = () => {
  seq += 1;
  return `2401-${String(seq).padStart(2, '0')}`;
};

test('AC11 未登录：每个 /api/admin/** 都 401 且数据不变', async () => {
  const month = nextMonth();
  const m = await createMonth(env.app, cookie, { month, sessions: [session(`${month}-10`)] });
  const sid = m.sessions[0].id;
  await register(env.app, sid, '测试甲', '13800000001', { now: NOW });
  const regId = (await roster(env.app, cookie, sid)).entries[0].id;
  const calls = [
    ['GET', '/api/admin/me'],
    ['GET', '/api/admin/months'],
    ['GET', `/api/admin/months/${month}`],
    ['POST', '/api/admin/months', { month: nextMonth(), bookTitle: 'x', bookAuthor: 'y', status: 'published', sessions: [session('2401-12-01')] }],
    ['PUT', `/api/admin/months/${month}`, { bookTitle: '被改', bookAuthor: 'y', status: 'draft', sessions: [] }],
    ['GET', `/api/admin/sessions/${sid}/roster`],
    ['PUT', `/api/admin/registrations/${regId}/attendance`, { attended: true }],
    ['POST', `/api/admin/sessions/${sid}/walkins`, { name: '路人' }],
    ['DELETE', '/api/admin/walkins/1'],
    ['POST', '/api/admin/logout'],
  ];
  for (const cookieValue of [undefined, 'bc_session=forged-token-value-1234567890']) {
    for (const [method, url, body] of calls) {
      const r = await req(env.app, method, url, body, { cookie: cookieValue });
      assert.equal(r.status, 401, `${method} ${url}`);
      assert.deepEqual(r.body, { error: '请先以组织者身份登录', code: 'UNAUTHENTICATED' });
      assert.ok(!r.raw.includes('13800000001'));
    }
  }
  const after = await req(env.app, 'GET', `/api/admin/months/${month}`, undefined, { cookie });
  assert.equal(after.body.bookTitle, '额尔古纳河右岸');
  assert.equal(after.body.status, 'published');
  const ro = await roster(env.app, cookie, sid);
  assert.equal(ro.entries.length, 1);
  assert.equal(ro.entries[0].attended, false);
});

test('FR-021 登录：错误口令、空用户名、不存在的用户 → 同一句提示；成功 → Cookie；FR-023 退出', async () => {
  for (const body of [
    { username: ORG_USER, password: 'wrong' },
    { username: '', password: ORG_PASS },
    { username: ORG_USER, password: '' },
    { username: 'nobody', password: ORG_PASS },
  ]) {
    const r = await req(env.app, 'POST', '/api/admin/login', body);
    assert.equal(r.status, 401);
    assert.deepEqual(r.body, { error: '用户名或密码不正确', code: 'INVALID_CREDENTIALS' });
  }
  assert.equal((await req(env.app, 'POST', '/api/admin/login', { username: ORG_USER })).body.code, 'BAD_REQUEST');
  const res = await env.app.inject({
    method: 'POST',
    url: '/api/admin/login',
    headers: { 'content-type': 'application/json' },
    payload: JSON.stringify({ username: ORG_USER, password: ORG_PASS }),
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { username: ORG_USER, displayName: '测试组织者' });
  const setCookie = String(res.headers['set-cookie']);
  assert.match(setCookie, /bc_session=/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  const c = `bc_session=${res.cookies[0].value}`;
  assert.equal((await req(env.app, 'GET', '/api/admin/me', undefined, { cookie: c })).status, 200);
  const out = await req(env.app, 'POST', '/api/admin/logout', undefined, { cookie: c });
  assert.equal(out.status, 204);
  assert.equal((await req(env.app, 'GET', '/api/admin/me', undefined, { cookie: c })).status, 401);
});

test('AC12 新增月份 → 访客可见；修改书名、时间、地点、上限并新增一场 → 访客看到新内容', async () => {
  const month = nextMonth();
  const m = await createMonth(env.app, cookie, { month, sessions: [session(`${month}-10`), session(`${month}-20`)] });
  assert.equal(m.status, 'published');
  assert.equal(m.sessions.length, 2);
  const s0 = m.sessions[0];
  assert.deepEqual(
    keys(s0),
    ['attendedCount', 'capacity', 'date', 'endTime', 'endsAt', 'full', 'id', 'index', 'location', 'month', 'registrationCount', 'startTime', 'started', 'startsAt', 'status', 'walkinCount'],
  );
  const put = await req(
    env.app,
    'PUT',
    `/api/admin/months/${month}`,
    {
      bookTitle: '百年孤独',
      bookAuthor: '加西亚·马尔克斯',
      status: 'published',
      sessions: [
        { id: s0.id, date: `${month}-11`, startTime: '15:00', endTime: '17:00', location: '市图书馆 3 楼', capacity: 30 },
        { id: m.sessions[1].id, ...session(`${month}-20`) },
        session(`${month}-27`, '19:00', '21:00'),
      ],
    },
    { cookie },
  );
  assert.equal(put.status, 200);
  const pub = await req(env.app, 'GET', `/api/months/${month}`, undefined, { now: NOW });
  assert.equal(pub.body.bookTitle, '百年孤独');
  assert.equal(pub.body.sessions.length, 3);
  assert.deepEqual([pub.body.sessions[0].date, pub.body.sessions[0].startTime, pub.body.sessions[0].location], [`${month}-11`, '15:00', '市图书馆 3 楼']);
  // 改为草稿 → 访客看不到
  await req(env.app, 'PUT', `/api/admin/months/${month}`, { bookTitle: '百年孤独', bookAuthor: 'x', status: 'draft', sessions: put.body.sessions.map((s) => ({ id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, location: s.location, capacity: s.capacity })) }, { cookie });
  assert.equal((await req(env.app, 'GET', `/api/months/${month}`, undefined, { now: NOW })).status, 404);
});

test('FR-024 重复新增同一月份 → MONTH_EXISTS；FR-026 校验失败整次不生效', async () => {
  const month = nextMonth();
  await createMonth(env.app, cookie, { month, sessions: [session(`${month}-10`)] });
  const dup = await req(env.app, 'POST', '/api/admin/months', { month, bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [session(`${month}-10`)] }, { cookie });
  assert.equal(dup.status, 409);
  assert.deepEqual(dup.body, { error: '这个月份已经有书目，请到该月编辑', code: 'MONTH_EXISTS' });

  const bad = await req(
    env.app,
    'PUT',
    `/api/admin/months/${month}`,
    { bookTitle: '', bookAuthor: '作者', status: 'published', sessions: [session(`${month}-10`, '16:00', '14:00', { capacity: 0 })] },
    { cookie },
  );
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body, {
    error: '有 3 处需要修改',
    code: 'VALIDATION_FAILED',
    fields: { bookTitle: 'REQUIRED', 'sessions.0.endTime': 'END_BEFORE_START', 'sessions.0.capacity': 'CAPACITY_RANGE' },
  });
  const after = await req(env.app, 'GET', `/api/admin/months/${month}`, undefined, { cookie });
  assert.equal(after.body.bookTitle, '额尔古纳河右岸');
  assert.equal(after.body.sessions.length, 1);

  const newBad = await req(env.app, 'POST', '/api/admin/months', { month: nextMonth(), bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [] }, { cookie });
  assert.deepEqual(newBad.body.fields, { sessions: 'SESSIONS_REQUIRED' });
  const withId = await req(env.app, 'POST', '/api/admin/months', { month: nextMonth(), bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [{ id: 1, ...session('2401-12-01') }] }, { cookie });
  assert.equal(withId.body.code, 'BAD_REQUEST');
  const nf = await req(env.app, 'PUT', '/api/admin/months/2499-01', { bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [] }, { cookie });
  assert.deepEqual(nf.body, { error: '这个月份不存在', code: 'MONTH_NOT_FOUND' });
  const other = await createMonth(env.app, cookie, { month: nextMonth(), sessions: [session('2401-12-01')] });
  const unknown = await req(env.app, 'PUT', `/api/admin/months/${month}`, { bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [{ id: other.sessions[0].id, ...session(`${month}-10`) }] }, { cookie });
  assert.equal(unknown.body.code, 'UNKNOWN_SESSION');
  assert.deepEqual(keys(unknown.body), ['code', 'error']);
});

test('FR-025 / BR-8 删除场次：有报名 → SESSION_HAS_REGISTRATIONS；只有补记 → SESSION_HAS_ATTENDANCE；都没有 → 删除', async () => {
  const month = nextMonth();
  const m = await createMonth(env.app, cookie, {
    month,
    sessions: [session(`${month}-10`), session(`${month}-20`), session(`${month}-25`)],
  });
  const [a, b, c] = m.sessions;
  await register(env.app, a.id, '测试甲', '13800000001', { now: NOW });
  await req(env.app, 'POST', `/api/admin/sessions/${b.id}/walkins`, { name: '路人乙' }, { cookie });
  const keep = (s) => ({ id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, location: s.location, capacity: s.capacity });
  const base = { bookTitle: '额尔古纳河右岸', bookAuthor: '迟子建', status: 'published' };

  const r1 = await req(env.app, 'PUT', `/api/admin/months/${month}`, { ...base, bookTitle: '改了', sessions: [keep(b), keep(c)] }, { cookie });
  assert.equal(r1.status, 409);
  assert.deepEqual(r1.body, { error: `第 1 场（${month}-10 14:00）已有报名，不能删除`, code: 'SESSION_HAS_REGISTRATIONS' });
  const r2 = await req(env.app, 'PUT', `/api/admin/months/${month}`, { ...base, sessions: [keep(a), keep(c)] }, { cookie });
  assert.equal(r2.status, 409);
  assert.deepEqual(r2.body, { error: `第 2 场（${month}-20 14:00）已有到场记录，不能删除`, code: 'SESSION_HAS_ATTENDANCE' });
  const still = await req(env.app, 'GET', `/api/admin/months/${month}`, undefined, { cookie });
  assert.equal(still.body.bookTitle, '额尔古纳河右岸');
  assert.equal(still.body.sessions.length, 3);
  assert.equal((await roster(env.app, cookie, b.id)).entries.length, 1);
  const r3 = await req(env.app, 'PUT', `/api/admin/months/${month}`, { ...base, sessions: [keep(a), keep(b)] }, { cookie });
  assert.equal(r3.status, 200);
  assert.equal(r3.body.sessions.length, 2);
});

test('FR-027 上限改为小于已报名人数：保留报名，访客显示已满', async () => {
  const month = nextMonth();
  const m = await createMonth(env.app, cookie, { month, sessions: [session(`${month}-10`, '14:00', '16:00', { capacity: 5 })] });
  const s = m.sessions[0];
  for (let i = 1; i <= 3; i++) await register(env.app, s.id, `测试${i}`, `1380000000${i}`, { now: NOW });
  const r = await req(env.app, 'PUT', `/api/admin/months/${month}`, { bookTitle: 'a', bookAuthor: 'b', status: 'published', sessions: [{ id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, location: s.location, capacity: 2 }] }, { cookie });
  assert.equal(r.status, 200);
  assert.equal(r.body.sessions[0].registrationCount, 3);
  assert.equal(r.body.sessions[0].full, true);
  assert.equal((await req(env.app, 'GET', `/api/sessions/${s.id}`, undefined, { now: NOW })).body.status, 'full');
  assert.equal((await register(env.app, s.id, '测试4', '13800000004', { now: NOW })).body.code, 'SESSION_FULL');
});

test('AC8–AC10 名单、勾选到场、补记与删除补记', async () => {
  const month = nextMonth();
  const m = await createMonth(env.app, cookie, { month, sessions: [session(`${month}-10`, '14:00', '16:00', { capacity: 3 })] });
  const sid = m.sessions[0].id;
  await register(env.app, sid, '张三', '13800000001', { now: '2400-01-05T10:00:00+08:00' });
  await register(env.app, sid, '李四', '13800000002', { now: '2400-01-05T09:00:00+08:00' });
  await register(env.app, sid, '王五', '13800000003', { now: '2400-01-06T09:00:00+08:00' });

  const list = await req(env.app, 'GET', '/api/admin/months', undefined, { cookie });
  const sess = list.body.months.find((x) => x.month === month).sessions[0];
  assert.deepEqual([sess.registrationCount, sess.capacity, sess.full], [3, 3, true]);

  let ro = await roster(env.app, cookie, sid);
  assert.deepEqual(ro.entries.map((e) => e.name), ['李四', '张三', '王五']);
  assert.deepEqual(ro.entries.map((e) => e.phone), ['13800000002', '13800000001', '13800000003']);
  assert.deepEqual(ro.stats, { registrationCount: 3, capacity: 3, attendedCount: 0, attendedRegisteredCount: 0, walkinCount: 0, noShowCount: 3 });

  const [li, zhang] = ro.entries;
  const t1 = await req(env.app, 'PUT', `/api/admin/registrations/${li.id}/attendance`, { attended: true }, { cookie });
  assert.equal(t1.body.entry.attended, true);
  const t2 = await req(env.app, 'PUT', `/api/admin/registrations/${zhang.id}/attendance`, { attended: true }, { cookie });
  assert.deepEqual(t2.body.stats, { registrationCount: 3, capacity: 3, attendedCount: 2, attendedRegisteredCount: 2, walkinCount: 0, noShowCount: 1 });

  const w = await req(env.app, 'POST', `/api/admin/sessions/${sid}/walkins`, { name: '  路人甲 ', phone: '' }, { cookie });
  assert.equal(w.status, 201);
  assert.deepEqual([w.body.entry.kind, w.body.entry.name, w.body.entry.phone], ['walkin', '路人甲', null]);
  assert.deepEqual(w.body.stats, { registrationCount: 3, capacity: 3, attendedCount: 3, attendedRegisteredCount: 2, walkinCount: 1, noShowCount: 1 });
  const badW = await req(env.app, 'POST', `/api/admin/sessions/${sid}/walkins`, { name: '', phone: '123' }, { cookie });
  assert.deepEqual(badW.body.fields, { name: 'NAME_REQUIRED', phone: 'PHONE_INVALID' });

  ro = await roster(env.app, cookie, sid);
  assert.equal(ro.entries[3].kind, 'walkin');
  assert.equal(ro.session.registrationCount, 3);
  assert.equal((await req(env.app, 'GET', `/api/sessions/${sid}`, undefined, { now: NOW })).body.status, 'full');

  const del = await req(env.app, 'DELETE', `/api/admin/walkins/${w.body.entry.id}`, undefined, { cookie });
  assert.equal(del.body.stats.attendedCount, 2);
  assert.equal((await req(env.app, 'DELETE', `/api/admin/walkins/${w.body.entry.id}`, undefined, { cookie })).body.code, 'WALKIN_NOT_FOUND');

  const off = await req(env.app, 'PUT', `/api/admin/registrations/${zhang.id}/attendance`, { attended: false }, { cookie });
  assert.equal(off.body.stats.attendedCount, 1);
  assert.equal((await req(env.app, 'PUT', '/api/admin/registrations/999999999/attendance', { attended: true }, { cookie })).body.code, 'REGISTRATION_NOT_FOUND');
  assert.equal((await req(env.app, 'GET', '/api/admin/sessions/999999999/roster', undefined, { cookie })).body.code, 'SESSION_NOT_FOUND');
  assert.equal((await req(env.app, 'POST', '/api/admin/sessions/999999999/walkins', { name: '甲' }, { cookie })).body.code, 'SESSION_NOT_FOUND');
});
