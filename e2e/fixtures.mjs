// 端到端用例的造数与清理（编码计划 §6.2、§6.5）。只在 2200 年以后的月份里造数，用例结束即删除。
import crypto from 'node:crypto';
import { test as base, expect, request } from '@playwright/test';

export const BASE = process.env.AIDH_SERVICE_WEB_URL.replace(/\/$/, '');
const TOKEN = process.env.AIDH_SECRET_TEST_HOOKS_TOKEN;
const ORG_USER = process.env.AIDH_SECRET_E2E_ORGANIZER_USERNAME;
const ORG_PASS = process.env.AIDH_SECRET_E2E_ORGANIZER_PASSWORD;

const rand = (n) => crypto.randomInt(n);
export const randomPhone = () => '1' + (3 + rand(7)) + String(rand(1e9)).padStart(9, '0');
export const randomName = () => '测试' + crypto.randomBytes(3).toString('hex').slice(0, 4);
const pad = (n) => String(n).padStart(2, '0');

/** 已登录的组织者接口客户端。 */
export async function asOrganizer() {
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { 'x-test-token': TOKEN } });
  const r = await ctx.post('/api/admin/login', { data: { username: ORG_USER, password: ORG_PASS } });
  if (r.status() !== 200) throw new Error(`测试组织者登录失败：HTTP ${r.status()}`);
  return ctx;
}

/** 访客接口客户端；now 为测试时钟。 */
export async function asVisitor(now) {
  const headers = { 'x-test-token': TOKEN };
  if (now) headers['x-test-now'] = now;
  return request.newContext({ baseURL: BASE, extraHTTPHeaders: headers });
}

export async function cleanupMonth(month) {
  const ctx = await request.newContext({ baseURL: BASE });
  const r = await ctx.delete(`/api/test/months/${month}`, { headers: { 'x-test-token': TOKEN } });
  await ctx.dispose();
  if (r.status() !== 204) throw new Error(`清理 ${month} 失败：HTTP ${r.status()}（测试入口未开放？）`);
}

/** 给浏览器上下文设测试时钟（所有请求带 X-Test-Now）。 */
export async function setClock(context, iso) {
  await context.setExtraHTTPHeaders({ 'x-test-token': TOKEN, 'x-test-now': iso });
}

export const session = (date, startTime = '14:00', endTime = '16:30', extra = {}) => ({
  date,
  startTime,
  endTime,
  location: '城市书房 二楼活动室（文化路 88 号）',
  capacity: 20,
  ...extra,
});

export const test = base.extend({
  /** tm：本用例的造数助手，用例结束时删除它造的全部月份。 */
  tm: async ({ context }, use) => {
    const months = new Set();
    const org = await asOrganizer();
    const helper = {
      org,
      /** 在 2200–9899 年随机取一个月份（本用例内唯一）；offset 给出相邻月份。 */
      testMonth() {
        for (;;) {
          const y = 2200 + rand(7700);
          const m = 1 + rand(11); // 1–11，保证“下一个月”在同一年
          const month = `${y}-${pad(m)}`;
          if (!months.has(month)) {
            months.add(month);
            return month;
          }
        }
      },
      nextOf(month) {
        const [y, m] = month.split('-').map(Number);
        const n = `${y}-${pad(m + 1)}`;
        months.add(n);
        return n;
      },
      prevOf(month) {
        const [y, m] = month.split('-').map(Number);
        const p = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
        months.add(p);
        return p;
      },
      async createMonth(input) {
        months.add(input.month);
        await cleanupMonth(input.month); // 万一有上次中断留下的同名月份
        const r = await org.post('/api/admin/months', {
          data: { bookTitle: '额尔古纳河右岸', bookAuthor: '迟子建', status: 'published', ...input },
        });
        expect(r.status(), await r.text()).toBe(201);
        return r.json();
      },
      async register(sessionId, name, phone, now) {
        const v = await asVisitor(now);
        const r = await v.post(`/api/sessions/${sessionId}/registrations`, { data: { name, phone } });
        const body = await r.json();
        await v.dispose();
        return { status: r.status(), body };
      },
      async roster(sessionId) {
        const r = await org.get(`/api/admin/sessions/${sessionId}/roster`);
        expect(r.status()).toBe(200);
        return r.json();
      },
      /** 让浏览器以测试组织者身份登录（复制接口客户端的 Cookie）。 */
      async loginBrowser() {
        const state = await org.storageState();
        await context.addCookies(state.cookies);
      },
    };
    await use(helper);
    for (const m of months) await cleanupMonth(m);
    await org.dispose();
  },
});

export { expect };
