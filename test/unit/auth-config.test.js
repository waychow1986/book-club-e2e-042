import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, parseAccounts, checkLogin } from '../../src/auth.js';
import { loadConfig, ConfigError } from '../../src/config.js';

const baseEnv = async () => ({
  AIDH_DEP_DB_ADDRESS: 'db.example:5432',
  AIDH_DEP_DB_DATABASE: 'd',
  AIDH_DEP_DB_USER: 'u',
  AIDH_DEP_DB_PASSWORD: 'p',
  AIDH_SECRET_ORGANIZER_ACCOUNTS: JSON.stringify([{ username: 'org', displayName: '林老师', passwordHash: await hashPassword('right-pass') }]),
});

test('口令散列与校验；任一项错误或为空都返回 null', async () => {
  const accounts = parseAccounts(JSON.stringify([{ username: 'org', displayName: '林老师', passwordHash: await hashPassword('pw-1') }]));
  assert.deepEqual(await checkLogin(accounts, ' org ', 'pw-1'), { username: 'org', displayName: '林老师' });
  assert.equal(await checkLogin(accounts, 'org', 'pw-2'), null);
  assert.equal(await checkLogin(accounts, 'nobody', 'pw-1'), null);
  assert.equal(await checkLogin(accounts, '', 'pw-1'), null);
  assert.equal(await checkLogin(accounts, 'org', ''), null);
  assert.equal(await checkLogin(accounts, 'org', 'x'.repeat(201)), null);
});

test('ORGANIZER_ACCOUNTS 解析：格式不对时抛错', () => {
  for (const bad of ['', 'not json', '[]', '{}', '[{"username":"a"}]', '[{"username":"a","passwordHash":"plain"}]']) {
    assert.throws(() => parseAccounts(bad), bad);
  }
});

test('配置：缺少变量只报变量名；账号格式不对；令牌太短', async () => {
  const env = await baseEnv();
  const c = loadConfig(env);
  assert.equal(c.db.host, 'db.example');
  assert.equal(c.db.port, 5432);
  assert.equal(c.testHooksEnabled, false);
  assert.equal(c.port, 8080);

  const e1 = (() => { try { loadConfig({ ...env, AIDH_DEP_DB_PASSWORD: '' }); } catch (e) { return e; } })();
  assert.ok(e1 instanceof ConfigError);
  assert.match(e1.message, /AIDH_DEP_DB_PASSWORD/);

  const e2 = (() => { try { loadConfig({ ...env, AIDH_SECRET_ORGANIZER_ACCOUNTS: '[{"username":"x","passwordHash":"secret-ish"}]' }); } catch (e) { return e; } })();
  assert.equal(e2.message, 'ORGANIZER_ACCOUNTS 格式不正确');
  assert.ok(!e2.message.includes('secret-ish'));

  assert.throws(() => loadConfig({ ...env, AIDH_SECRET_TEST_HOOKS_TOKEN: 'short' }), ConfigError);
  const on = loadConfig({ ...env, AIDH_SECRET_TEST_HOOKS_TOKEN: 'x'.repeat(32) });
  assert.equal(on.testHooksEnabled, true);
  assert.equal(loadConfig({ ...env, AIDH_DEP_DB_SSLMODE: 'require' }).db.ssl.rejectUnauthorized, true);
});
