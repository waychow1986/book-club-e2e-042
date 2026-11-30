// 集成测试公共部分：连依赖 db 的 dev 实例（AIDH_DEP_DB_*），每次建独立 schema，进程内 buildApp。
import crypto from 'node:crypto';
import { Writable } from 'node:stream';
import { loadConfig } from '../../src/config.js';
import { createPool, migrate } from '../../src/db.js';
import { buildApp } from '../../src/app.js';
import { hashPassword } from '../../src/auth.js';

export const TOKEN = crypto.randomBytes(24).toString('hex'); // 48 位
export const ORG_USER = 'it-organizer';
export const ORG_PASS = crypto.randomBytes(12).toString('base64url');

let accountsJson;
async function accounts() {
  if (!accountsJson) {
    accountsJson = JSON.stringify([{ username: ORG_USER, displayName: '测试组织者', passwordHash: await hashPassword(ORG_PASS) }]);
  }
  return accountsJson;
}

/** 构造配置：数据库取注入的 dev 实例；组织者账号由测试自己生成（只在内存中）。 */
export async function makeConfig({ token = TOKEN } = {}) {
  const env = { ...process.env, AIDH_SECRET_ORGANIZER_ACCOUNTS: await accounts() };
  delete env.AIDH_SECRET_TEST_HOOKS_TOKEN;
  if (token) env.AIDH_SECRET_TEST_HOOKS_TOKEN = token;
  return loadConfig(env);
}

/** 建一个独立 schema 的环境。返回 { app, pool, logs, close }。 */
export async function setup({ token = TOKEN } = {}) {
  const config = await makeConfig({ token });
  const schema = 'it_' + crypto.randomBytes(6).toString('hex');
  const admin = createPool(config.db);
  await admin.query(`create schema ${schema}`);
  await admin.end();
  const pool = createPool({ ...config.db, schema });
  await migrate(pool);
  const logs = [];
  const logStream = new Writable({
    write(chunk, _enc, cb) {
      logs.push(chunk.toString());
      cb();
    },
  });
  const app = await buildApp(config, { db: pool }, { logStream });
  await app.ready();
  return {
    app,
    pool,
    schema,
    logs,
    async close() {
      await app.close();
      await pool.query(`drop schema ${schema} cascade`);
      await pool.end();
    },
  };
}

/** 发 JSON 请求。opts.now 设测试时钟；opts.cookie 带登录 Cookie。 */
export async function req(app, method, url, body, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (opts.now) {
    headers['x-test-token'] = TOKEN;
    headers['x-test-now'] = opts.now;
  }
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await app.inject({ method, url, headers, payload: body === undefined ? undefined : JSON.stringify(body) });
  let json;
  try {
    json = res.body ? JSON.parse(res.body) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.statusCode, body: json, raw: res.body, headers: res.headers };
}

export async function login(app) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/admin/login',
    headers: { 'content-type': 'application/json' },
    payload: JSON.stringify({ username: ORG_USER, password: ORG_PASS }),
  });
  if (res.statusCode !== 200) throw new Error('login failed ' + res.statusCode);
  const c = res.cookies.find((x) => x.name === 'bc_session');
  return `bc_session=${c.value}`;
}

export function session(date, startTime = '14:00', endTime = '16:30', extra = {}) {
  return { date, startTime, endTime, location: '城市书房 二楼活动室', capacity: 20, ...extra };
}

/** 以组织者身份新建月份，返回 AdminMonth。 */
export async function createMonth(app, cookie, input) {
  const body = { bookTitle: '额尔古纳河右岸', bookAuthor: '迟子建', status: 'published', ...input };
  const r = await req(app, 'POST', '/api/admin/months', body, { cookie });
  if (r.status !== 201) throw new Error('createMonth failed ' + r.status + ' ' + r.raw);
  return r.body;
}

export async function register(app, sessionId, name, phone, opts) {
  return req(app, 'POST', `/api/sessions/${sessionId}/registrations`, { name, phone }, opts);
}

export async function roster(app, cookie, sessionId) {
  const r = await req(app, 'GET', `/api/admin/sessions/${sessionId}/roster`, undefined, { cookie });
  if (r.status !== 200) throw new Error('roster failed ' + r.status);
  return r.body;
}

export function keys(obj) {
  return Object.keys(obj).sort();
}
