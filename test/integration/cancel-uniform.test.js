// AC7、FR-017–FR-020：取消报名；“报过 / 没报过”响应逐字节相同（编码计划 §4.2）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, req, login, createMonth, register, roster, session, keys } from './helpers.js';

const NOW = '2200-03-05T10:00:00+08:00';
const P = '13800001234';
const Q = '13899991234'; // 与 P 打码后相同：138****1234
let env;
let cookie;

before(async () => {
  env = await setup();
  cookie = await login(env.app);
});
after(() => env.close());

let seq = 0;
async function newSession(capacity) {
  seq += 1;
  const month = `2202-${String(seq).padStart(2, '0')}`;
  const m = await createMonth(env.app, cookie, { month, sessions: [session(`${month}-13`, '14:00', '16:30', { capacity })] });
  return m.sessions[0];
}

const cancel = (id, phone, now = NOW) => req(env.app, 'POST', `/api/sessions/${id}/cancellations`, { phone }, { now });
const statusOf = async (id) => (await req(env.app, 'GET', `/api/sessions/${id}`, undefined, { now: NOW })).body.status;

function sameExceptDate(a, b) {
  const strip = (h) => {
    const o = { ...h };
    delete o.date;
    return o;
  };
  assert.deepEqual(strip(a.headers), strip(b.headers));
  assert.equal(a.headers['content-length'], b.headers['content-length']);
}

test('已满场次：没报过（Q）与报过（P）的取消响应逐字节相同；只有 P 真的被取消', async () => {
  const s = await newSession(1);
  assert.equal((await register(env.app, s.id, '测试甲', P, { now: NOW })).status, 201);
  assert.equal(await statusOf(s.id), 'full');

  const a = await cancel(s.id, Q);
  assert.equal(await statusOf(s.id), 'full');
  assert.equal((await roster(env.app, cookie, s.id)).entries.length, 1);

  const b = await cancel(s.id, P);
  assert.equal(await statusOf(s.id), 'open');
  const ro = await roster(env.app, cookie, s.id);
  assert.equal(ro.entries.length, 0);
  assert.equal(ro.stats.registrationCount, 0);

  assert.equal(a.status, 200);
  assert.equal(a.status, b.status);
  sameExceptDate(a, b);
  assert.equal(a.raw, b.raw);
  for (const w of ['status', 'full', 'open', 'Count', 'capacity']) assert.ok(!a.raw.includes(w), w);
  assert.equal(a.body.outcome, 'processed');
  assert.equal(a.body.maskedPhone, '138****1234');
  assert.deepEqual(keys(a.body.session), ['bookTitle', 'date', 'endTime', 'endsAt', 'id', 'index', 'location', 'month', 'startTime', 'startsAt']);
});

test('未满场次：报过 / 没报过同样逐字节相同，结构与已满场次一致；取消后可重新报名', async () => {
  const s = await newSession(5);
  await register(env.app, s.id, '测试乙', P, { now: NOW });
  const a = await cancel(s.id, Q);
  const b = await cancel(s.id, P);
  assert.equal(a.raw, b.raw);
  sameExceptDate(a, b);
  assert.deepEqual(keys(a.body), ['maskedPhone', 'outcome', 'session']);
  assert.equal((await roster(env.app, cookie, s.id)).entries.length, 0);
  assert.equal((await register(env.app, s.id, '测试乙', P, { now: NOW })).status, 201);
});

test('FR-020 开始之后不能取消；FR-018 手机号无效不取消', async () => {
  const s = await newSession(5);
  await register(env.app, s.id, '测试丙', P, { now: NOW });
  const late = await cancel(s.id, P, s.startsAt);
  assert.equal(late.status, 409);
  assert.deepEqual(late.body, { error: '讨论已开始，不能再取消', code: 'SESSION_STARTED' });
  const bad = await cancel(s.id, '12345');
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body, { error: '有 1 处需要修改', code: 'VALIDATION_FAILED', fields: { phone: 'PHONE_INVALID' } });
  const empty = await cancel(s.id, '');
  assert.deepEqual(empty.body.fields, { phone: 'PHONE_REQUIRED' });
  assert.equal((await roster(env.app, cookie, s.id)).entries.length, 1);
  assert.equal((await cancel(987654321, P)).body.code, 'SESSION_NOT_FOUND');
});

test('取消页场次列表：只含已发布、未开始的场次，不含 status', async () => {
  const s = await newSession(5);
  const list = await req(env.app, 'GET', '/api/cancellable-sessions', undefined, { now: NOW });
  const found = list.body.sessions.find((x) => x.id === s.id);
  assert.ok(found);
  assert.equal(found.bookTitle, '额尔古纳河右岸');
  assert.ok(!('status' in found));
  const later = await req(env.app, 'GET', '/api/cancellable-sessions', undefined, { now: s.startsAt });
  assert.ok(!later.body.sessions.some((x) => x.id === s.id));
});
