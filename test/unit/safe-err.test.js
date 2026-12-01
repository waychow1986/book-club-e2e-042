import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeErr } from '../../src/logger.js';

const PHONE = '13800001234';
const NAME = '测试甲';

class DatabaseError extends Error {}

test('safeErr 不输出 message、detail、where、hint 等可能带取值的字段', () => {
  const e = new DatabaseError(`duplicate key ${PHONE} ${NAME}`);
  Object.assign(e, {
    code: '23505',
    detail: `Key (session_id, phone)=(12, ${PHONE}) already exists. ${NAME}`,
    where: `PL/pgSQL function f(${PHONE})`,
    hint: `try ${NAME}`,
    internalQuery: `select '${PHONE}'`,
    schema: 'public',
    table: 'registrations',
    column: 'phone',
    constraint: 'registrations_session_phone_key',
    dataType: 'text',
    routine: '_bt_check_unique',
    position: '10',
  });
  const out = safeErr(e);
  const s = JSON.stringify(out);
  assert.ok(!s.includes(PHONE));
  assert.ok(!s.includes(NAME));
  assert.equal(out.type, 'DatabaseError');
  assert.equal(out.code, '23505');
  assert.equal(out.constraint, 'registrations_session_phone_key');
  assert.equal(out.table, 'registrations');
  assert.equal(out.routine, '_bt_check_unique');
  assert.match(out.stack, /^ {4}at /);
  for (const k of ['message', 'detail', 'where', 'hint', 'internalQuery', 'schema', 'dataType', 'position']) {
    assert.ok(!(k in out), k);
  }
});

test('普通 Error 的 message 含手机号时，栈中也不含', () => {
  const e = new TypeError(`bad ${PHONE}\nsecond line ${NAME}`);
  e.cause = Object.assign(new Error(`cause ${PHONE}`), { code: 'ECONNREFUSED', detail: NAME });
  const s = JSON.stringify(safeErr(e));
  assert.ok(!s.includes(PHONE));
  assert.ok(!s.includes(NAME));
  assert.match(s, /ECONNREFUSED/);
  assert.match(s, /TypeError/);
});

test('code 不是错误码形式时不输出', () => {
  const out = safeErr(Object.assign(new Error('x'), { code: `bad ${PHONE}` }));
  assert.ok(!('code' in out));
});
