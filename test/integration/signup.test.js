// AC3–AC6：报名、重复、校验、名额上限与并发（FR-010–FR-016）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, req, login, createMonth, register, roster, session, keys } from './helpers.js';

const NOW = '2200-03-05T10:00:00+08:00';
let env;
let cookie;

before(async () => {
  env = await setup();
  cookie = await login(env.app);
});
after(() => env.close());

let monthSeq = 0;
async function newSession(capacity = 20, extra = {}) {
  monthSeq += 1;
  const month = `2201-${String(monthSeq).padStart(2, '0')}`;
  const m = await createMonth(env.app, cookie, {
    month,
    sessions: [session(`${month}-13`, '14:00', '16:30', { capacity }), session(`${month}-20`, '19:00', '21:00')],
    ...extra,
  });
  return m.sessions[0];
}

test('AC3 不登录报名成功；名单可见姓名与完整手机号', async () => {
  const s = await newSession();
  const r = await register(env.app, s.id, '  张三  ', '13812345678', { now: NOW });
  assert.equal(r.status, 201);
  assert.equal(r.body.registration.name, '张三');
  assert.equal(r.body.registration.maskedPhone, '138****5678');
  assert.equal(r.body.registration.session.bookTitle, '额尔古纳河右岸');
  assert.equal(r.body.registration.session.status, 'open');
  assert.equal(r.body.registration.session.index, 1);
  assert.ok(!r.raw.includes('13812345678'));
  const ro = await roster(env.app, cookie, s.id);
  assert.equal(ro.entries.length, 1);
  assert.equal(ro.entries[0].name, '张三');
  assert.equal(ro.entries[0].phone, '13812345678');
  assert.equal(ro.entries[0].kind, 'registration');
  assert.match(ro.entries[0].registeredAt, /^2200-03-05T10:00:00\+08:00$/);
});

test('AC4 同一手机号再报同一场 → ALREADY_REGISTERED，名单仍 1 条；可报同月另一场', async () => {
  const s = await newSession();
  assert.equal((await register(env.app, s.id, '李四', '13912345678', { now: NOW })).status, 201);
  const r = await register(env.app, s.id, '李四改名', '13912345678', { now: NOW });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body, { error: '该手机号已经报名过这一场', code: 'ALREADY_REGISTERED' });
  assert.equal((await roster(env.app, cookie, s.id)).entries.length, 1);
  const other = await req(env.app, 'GET', `/api/sessions/${s.id}`, undefined, { now: NOW });
  const sib = other.body.siblings[0];
  assert.equal((await register(env.app, sib.id, '李四', '13912345678', { now: NOW })).status, 201);
});

test('AC5 姓名为空、手机号无效 → VALIDATION_FAILED + fields，名单不增加', async () => {
  const s = await newSession();
  const cases = [
    [{ name: '', phone: '12345' }, { name: 'NAME_REQUIRED', phone: 'PHONE_INVALID' }],
    [{ name: '   ', phone: '' }, { name: 'NAME_REQUIRED', phone: 'PHONE_REQUIRED' }],
    [{ name: '一'.repeat(21), phone: '13812345678' }, { name: 'NAME_TOO_LONG' }],
    [{ name: '王五', phone: '12812345678' }, { phone: 'PHONE_INVALID' }],
  ];
  for (const [body, fields] of cases) {
    const r = await req(env.app, 'POST', `/api/sessions/${s.id}/registrations`, body, { now: NOW });
    assert.equal(r.status, 400);
    assert.deepEqual(keys(r.body), ['code', 'error', 'fields']);
    assert.equal(r.body.code, 'VALIDATION_FAILED');
    assert.deepEqual(r.body.fields, fields);
    assert.equal(r.body.error, `有 ${Object.keys(fields).length} 处需要修改`);
  }
  assert.equal((await roster(env.app, cookie, s.id)).entries.length, 0);
});

test('请求体类型不对、多字段、非 JSON → BAD_REQUEST / UNSUPPORTED_MEDIA_TYPE，键集合恰为 {error, code}', async () => {
  const s = await newSession();
  for (const body of [{ name: 1, phone: '13812345678' }, { name: '张三' }, { name: '张三', phone: '13812345678', x: 1 }, []]) {
    const r = await req(env.app, 'POST', `/api/sessions/${s.id}/registrations`, body, { now: NOW });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.deepEqual(keys(r.body), ['code', 'error']);
    assert.equal(r.body.code, 'BAD_REQUEST');
  }
  const bad = await env.app.inject({ method: 'POST', url: `/api/sessions/${s.id}/registrations`, headers: { 'content-type': 'application/json' }, payload: '{bad' });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(keys(bad.json()), ['code', 'error']);
  const text = await env.app.inject({ method: 'POST', url: `/api/sessions/${s.id}/registrations`, headers: { 'content-type': 'text/plain' }, payload: 'name=a' });
  assert.equal(text.statusCode, 415);
  assert.deepEqual(text.json(), { error: '请求须为 application/json', code: 'UNSUPPORTED_MEDIA_TYPE' });
  const form = await env.app.inject({ method: 'POST', url: `/api/sessions/${s.id}/registrations`, headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'name=a&phone=13812345678' });
  assert.equal(form.statusCode, 415);
});

test('AC6 上限 N：报满后访客状态 full，新报名 SESSION_FULL，名单仍 N 人', async () => {
  const s = await newSession(2);
  assert.equal((await register(env.app, s.id, '甲', '13800000001', { now: NOW })).status, 201);
  const second = await register(env.app, s.id, '乙', '13800000002', { now: NOW });
  assert.equal(second.body.registration.session.status, 'full');
  const r = await register(env.app, s.id, '丙', '13800000003', { now: NOW });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body, { error: '这一场已经报满，不设候补', code: 'SESSION_FULL' });
  const pub = await req(env.app, 'GET', `/api/sessions/${s.id}`, undefined, { now: NOW });
  assert.equal(pub.body.status, 'full');
  assert.ok(!('capacity' in pub.body) && !('registrationCount' in pub.body));
  assert.equal((await roster(env.app, cookie, s.id)).stats.registrationCount, 2);
  // 已报过名的人在满员场次再报 → 已经报名过（重复先于已满）
  const dup = await register(env.app, s.id, '甲', '13800000001', { now: NOW });
  assert.equal(dup.body.code, 'ALREADY_REGISTERED');
});

test('FR-015 并发：20 个并发报名争 5 个名额 → 恰好 5 条；同一手机号并发 → 恰好 1 条', async () => {
  const s = await newSession(5);
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => register(env.app, s.id, `并发${i}`, `1370000${String(i).padStart(4, '0')}`, { now: NOW })),
  );
  assert.equal(results.filter((r) => r.status === 201).length, 5);
  assert.equal(results.filter((r) => r.body.code === 'SESSION_FULL').length, 15);
  assert.equal((await roster(env.app, cookie, s.id)).stats.registrationCount, 5);

  const s2 = await newSession(50);
  const same = await Promise.all(Array.from({ length: 8 }, () => register(env.app, s2.id, '同号', '13600000000', { now: NOW })));
  assert.equal(same.filter((r) => r.status === 201).length, 1);
  assert.equal(same.filter((r) => r.body.code === 'ALREADY_REGISTERED').length, 7);
  assert.equal((await roster(env.app, cookie, s2.id)).entries.length, 1);
});

test('FR-016 开始时刻已到 → SESSION_STARTED；不存在 / 草稿场次 → SESSION_NOT_FOUND', async () => {
  const s = await newSession();
  const r = await register(env.app, s.id, '张三', '13812345678', { now: s.startsAt });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body, { error: '报名已截止', code: 'SESSION_STARTED' });
  assert.equal((await register(env.app, 999999999, '张三', '13812345678', { now: NOW })).body.code, 'SESSION_NOT_FOUND');
  assert.equal((await register(env.app, 'abc', '张三', '13812345678', { now: NOW })).body.code, 'SESSION_NOT_FOUND');
  const d = await newSession(20, { status: 'draft' });
  const rd = await register(env.app, d.id, '张三', '13812345678', { now: NOW });
  assert.equal(rd.status, 404);
  assert.deepEqual(rd.body, { error: '这一场不存在或尚未发布', code: 'SESSION_NOT_FOUND' });
});
