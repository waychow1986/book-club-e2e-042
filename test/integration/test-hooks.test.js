// 编码计划 §6.3：测试入口三种配置；/healthz。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, makeConfig, req, login, createMonth, register, session, TOKEN } from './helpers.js';
import { ConfigError } from '../../src/config.js';

test('没有令牌：X-Test-Now 不起作用；清理接口与任意不存在的路径一样是 404', async () => {
  const env = await setup({ token: null });
  try {
    const cookie = await login(env.app);
    await createMonth(env.app, cookie, { month: '2500-01', sessions: [session('2500-01-10')] });
    const home = await req(env.app, 'GET', '/api/home', undefined, { headers: { 'x-test-token': TOKEN, 'x-test-now': '2500-01-05T10:00:00+08:00' } });
    assert.equal(home.status, 200);
    assert.notEqual(home.body.currentMonth, '2500-01');
    const del = await req(env.app, 'DELETE', '/api/test/months/2500-01', undefined, { headers: { 'x-test-token': TOKEN } });
    const other = await req(env.app, 'DELETE', '/api/no-such-path', undefined, {});
    assert.equal(del.status, 404);
    assert.equal(del.raw, other.raw);
    assert.equal((await req(env.app, 'GET', '/api/admin/months/2500-01', undefined, { cookie })).status, 200);
    assert.ok(!env.logs.join('').includes('TEST_HOOKS_ENABLED'));
  } finally {
    await env.close();
  }
});

test('令牌太短：配置错误', async () => {
  await assert.rejects(() => makeConfig({ token: 'x'.repeat(31) }), ConfigError);
});

test('有令牌：测试时钟生效，错误令牌 400；清理只删 ≥ 2200 年，令牌错误 404', async () => {
  const env = await setup();
  try {
    assert.ok(env.logs.join('').includes('TEST_HOOKS_ENABLED'));
    const cookie = await login(env.app);
    const m = await createMonth(env.app, cookie, { month: '2500-02', sessions: [session('2500-02-10')] });
    await register(env.app, m.sessions[0].id, '测试甲', '13800000001', { now: '2500-02-01T10:00:00+08:00' });
    await req(env.app, 'POST', `/api/admin/sessions/${m.sessions[0].id}/walkins`, { name: '路人' }, { cookie });
    assert.equal((await req(env.app, 'GET', '/api/home', undefined, { now: '2500-02-05T10:00:00+08:00' })).body.currentMonth, '2500-02');
    const bad = await req(env.app, 'GET', '/api/home', undefined, { headers: { 'x-test-token': 'wrong', 'x-test-now': '2500-02-05T10:00:00+08:00' } });
    assert.deepEqual(bad.body, { error: '测试请求头不正确', code: 'BAD_TEST_HEADER' });
    const noTz = await req(env.app, 'GET', '/api/home', undefined, { headers: { 'x-test-token': TOKEN, 'x-test-now': '2500-02-05T10:00:00' } });
    assert.equal(noTz.body.code, 'BAD_TEST_HEADER');

    assert.equal((await req(env.app, 'DELETE', '/api/test/months/2500-02', undefined, { headers: { 'x-test-token': 'wrong' } })).status, 404);
    const forbidden = await req(env.app, 'DELETE', '/api/test/months/2199-12', undefined, { headers: { 'x-test-token': TOKEN } });
    assert.deepEqual([forbidden.status, forbidden.body.code], [403, 'FORBIDDEN_MONTH']);
    const ok = await req(env.app, 'DELETE', '/api/test/months/2500-02', undefined, { headers: { 'x-test-token': TOKEN } });
    assert.equal(ok.status, 204);
    assert.equal((await req(env.app, 'GET', '/api/admin/months/2500-02', undefined, { cookie })).status, 404);
    assert.equal((await req(env.app, 'DELETE', '/api/test/months/2500-02', undefined, { headers: { 'x-test-token': TOKEN } })).status, 204);
    assert.ok(!env.logs.join('').includes(TOKEN));
  } finally {
    await env.close();
  }
});

test('/healthz 正常时 200', async () => {
  const env = await setup();
  try {
    const r = await req(env.app, 'GET', '/healthz');
    assert.deepEqual([r.status, r.body], [200, { status: 'ok' }]);
  } finally {
    await env.close();
  }
});
