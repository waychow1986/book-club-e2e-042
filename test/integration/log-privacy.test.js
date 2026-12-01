// 编码计划 §7.3、§7.3.1：日志不含姓名、手机号、口令、Cookie；数据库报错带出取值时也不进日志。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, req, login, createMonth, register, session, ORG_PASS } from './helpers.js';

test('日志不含姓名、手机号、口令；数据库报错带出取值时也不进日志', async () => {
  const env = await setup();
  try {
    const NAME = '隐私测试甲';
    const PHONE = '13811112222';
    const cookie = await login(env.app);
    const m = await createMonth(env.app, cookie, { month: '2500-03', sessions: [session('2500-03-10'), session('2500-03-20')] });
    const now = '2500-03-01T10:00:00+08:00';
    assert.equal((await register(env.app, m.sessions[0].id, NAME, PHONE, { now })).status, 201);
    await register(env.app, m.sessions[0].id, NAME, PHONE, { now });
    await req(env.app, 'POST', `/api/sessions/${m.sessions[0].id}/cancellations`, { phone: PHONE }, { now });
    await req(env.app, 'POST', `/api/admin/sessions/${m.sessions[0].id}/walkins`, { name: NAME, phone: PHONE }, { cookie });

    // 测试 schema 中的触发器：报错信息与 DETAIL 都带姓名和手机号
    await env.pool.query(`
      create function boom() returns trigger language plpgsql as $f$
      begin
        raise exception 'boom %', new.phone using detail = new.name || new.phone, errcode = 'P0001';
      end $f$;
      create trigger boom before insert on registrations for each row execute function boom();`);
    const r = await register(env.app, m.sessions[1].id, NAME, PHONE, { now });
    assert.equal(r.status, 500);
    assert.deepEqual(r.body, { error: '服务暂时不可用，请稍后再试', code: 'INTERNAL' });

    const all = env.logs.join('');
    assert.ok(!all.includes(NAME), 'name in logs');
    assert.ok(!all.includes(PHONE), 'phone in logs');
    assert.ok(!all.includes(ORG_PASS), 'password in logs');
    assert.ok(!all.includes('bc_session='), 'cookie in logs');
    const errLine = env.logs.map((l) => JSON.parse(l)).find((l) => l.level === 'error');
    assert.ok(errLine, 'error line logged');
    assert.equal(errLine.err.code, 'P0001');
    assert.equal(errLine.msg, 'unhandled error');
  } finally {
    await env.close();
  }
});
