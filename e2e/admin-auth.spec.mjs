// AC11、FR-021–FR-023：登录拦截、统一错误提示、退出。
import { test, expect, session, randomName, randomPhone, asVisitor } from './fixtures.mjs';

const ORG_USER = process.env.AIDH_SECRET_E2E_ORGANIZER_USERNAME;
const ORG_PASS = process.env.AIDH_SECRET_E2E_ORGANIZER_PASSWORD;

test('AC11 未登录打开后台页面 → 转到登录页并说明需要先登录，页面上没有报名者信息；未登录写接口 401 且数据不变', async ({ page, tm }) => {
  const month = tm.testMonth();
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`)] });
  const sid = m.sessions[0].id;
  const name = randomName();
  const phone = randomPhone();
  await tm.register(sid, name, phone, `${month}-02T10:00:00+08:00`);

  for (const path of ['/admin', `/admin/session?id=${sid}`, `/admin/month?m=${month}`, '/admin/month?new=1']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login\?reason=auth/);
    await expect(page.getByText('请先以组织者身份登录', { exact: false })).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain(phone);
    expect(html).not.toContain(name);
  }

  const v = await asVisitor();
  const regId = (await tm.roster(sid)).entries[0].id;
  const calls = [
    ['get', `/api/admin/sessions/${sid}/roster`],
    ['get', '/api/admin/months'],
    ['post', '/api/admin/months', { month: tm.nextOf(month), bookTitle: 'x', bookAuthor: 'y', status: 'published', sessions: [session(`${month}-20`)] }],
    ['put', `/api/admin/months/${month}`, { bookTitle: '被改了', bookAuthor: 'y', status: 'draft', sessions: [] }],
    ['put', `/api/admin/registrations/${regId}/attendance`, { attended: true }],
    ['post', `/api/admin/sessions/${sid}/walkins`, { name: '路人' }],
    ['delete', '/api/admin/walkins/1'],
  ];
  for (const [method, url, data] of calls) {
    const r = await v[method](url, data ? { data } : undefined);
    expect(r.status(), `${method} ${url}`).toBe(401);
    const body = await r.json();
    expect(body).toEqual({ error: '请先以组织者身份登录', code: 'UNAUTHENTICATED' });
  }
  const ro = await tm.roster(sid);
  expect(ro.entries).toHaveLength(1);
  expect(ro.entries[0].attended).toBe(false);
  expect(ro.session.bookTitle).toBe('额尔古纳河右岸');
});

test('FR-021 错误口令、空用户名 → 同一句提示；登录页有账号说明，没有注册入口', async ({ page }) => {
  await page.goto('/admin/login');
  await expect(page.getByText('组织者账号由网站开通时设好，不开放注册；忘记密码请联系其他组织者或网站管理员。')).toBeVisible();
  await expect(page.getByRole('link', { name: /注册/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /注册/ })).toHaveCount(0);

  await page.getByLabel('用户名').fill(ORG_USER);
  await page.getByLabel('密码').fill(ORG_PASS + '-wrong');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('alert')).toContainText('用户名或密码不正确');
  const first = await page.getByRole('alert').innerText();

  await page.getByLabel('用户名').fill('');
  await page.getByLabel('密码').fill(ORG_PASS);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('alert')).toContainText('用户名或密码不正确');
  expect(await page.getByRole('alert').innerText()).toBe(first);
});

test('FR-023 登录 → 退出 → 再开后台被拦下', async ({ page }) => {
  await page.goto('/admin/login');
  await page.getByLabel('用户名').fill(ORG_USER);
  await page.getByLabel('密码').fill(ORG_PASS);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText('组织者后台')).toBeVisible();
  await expect(page.getByText(/组织者：/)).toBeVisible();
  await page.getByRole('button', { name: '退出' }).click();
  await expect(page).toHaveURL(/\/admin\/login\?reason=logout/);
  await expect(page.getByText('你已退出登录')).toBeVisible();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login\?reason=auth/);
});
