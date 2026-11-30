// AC8–AC10、FR-029–FR-034、FR-037：名单、到场、补记、查找、手机宽度。
import { test, expect, setClock, session, randomPhone, asVisitor } from './fixtures.mjs';

const label = (m) => `${m.slice(0, 4)}年${Number(m.slice(5))}月`;

async function prepare(tm, context, capacity = 10) {
  const month = tm.testMonth();
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`, '14:00', '16:30', { capacity })] });
  const s = m.sessions[0];
  const people = [
    ['测试甲', randomPhone(), `${month}-03T09:00:00+08:00`],
    ['测试乙', randomPhone(), `${month}-03T10:00:00+08:00`],
    ['测试丙', randomPhone(), `${month}-04T08:30:00+08:00`],
  ];
  for (const [n, p, t] of people) await tm.register(s.id, n, p, t);
  await tm.loginBrowser();
  await setClock(context, `${month}-13T15:00:00+08:00`);
  return { month, s, people };
}

const stat = (page, id) => page.getByTestId(id).locator('.n');

test('AC8 总览显示“3 / 上限”；名单页按报名时间显示 3 人的姓名、手机号、报名时间', async ({ page, context, tm }) => {
  const { month, s, people } = await prepare(tm, context);
  await page.goto('/admin');
  const region = page.getByRole('region', { name: label(month) });
  await expect(region.getByRole('row').filter({ hasText: '第 1 场' })).toContainText('3 / 10');
  await region.getByRole('link', { name: /名单/ }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/session\\?id=${s.id}`));
  await expect(stat(page, 'stat-registration')).toHaveText('3 / 10');
  const rows = page.getByRole('table', { name: '报名名单' }).getByRole('row');
  await expect(rows).toHaveCount(4);
  for (let i = 0; i < 3; i++) {
    const [n, p, t] = people[i];
    await expect(rows.nth(i + 1)).toContainText(n);
    await expect(rows.nth(i + 1)).toContainText(p);
    await expect(rows.nth(i + 1)).toContainText(`${t.slice(0, 10)} ${t.slice(11, 16)}`);
  }
});

test('AC9 勾选 2 人到场 → 统计到场 2、报了名没来 1；两种视图正确；刷新后勾选仍在；查看方式是 tab', async ({ page, context, tm }) => {
  const { s } = await prepare(tm, context);
  await page.goto(`/admin/session?id=${s.id}`);
  await page.getByRole('checkbox', { name: '测试甲 到场' }).check();
  await expect(page.getByRole('status').filter({ hasText: '已记为到场：测试甲' })).toBeVisible();
  await page.getByRole('checkbox', { name: '测试乙 到场' }).check();
  await expect(stat(page, 'stat-attended')).toHaveText('2');
  await expect(stat(page, 'stat-no-show')).toHaveText('1');
  await expect(stat(page, 'stat-attended-registered')).toHaveText('2');

  const tablist = page.getByRole('tablist', { name: '查看方式' });
  await expect(tablist.getByRole('tab')).toHaveCount(3);
  await expect(tablist.getByRole('button')).toHaveCount(0);
  await tablist.getByRole('tab', { name: /^到场名单/ }).click();
  await expect(tablist.getByRole('tab', { name: /^到场名单/ })).toHaveAttribute('aria-selected', 'true');
  const table = page.getByRole('table', { name: '报名名单' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).not.toContainText('测试丙');
  await tablist.getByRole('tab', { name: /^报了名没来/ }).click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('测试丙');
  await expect(table).toContainText('未到场');

  await page.reload();
  await expect(page.getByRole('checkbox', { name: '测试甲 到场' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '测试乙 到场' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '测试丙 到场' })).not.toBeChecked();
});

test('AC10 补记 1 人（只填姓名）→ 标“未报名到场”，到场 +1，报名人数与访客状态不变；FR-034 删除补记', async ({ page, context, tm }) => {
  const { s, month } = await prepare(tm, context, 3);
  await page.goto(`/admin/session?id=${s.id}`);
  await page.getByRole('checkbox', { name: '测试甲 到场' }).check();
  await expect(stat(page, 'stat-attended')).toHaveText('1');
  const form = page.getByRole('form', { name: '补记到场' });
  await form.getByLabel('姓名').fill('路人丁');
  await form.getByRole('button', { name: '补记到场' }).click();
  const row = page.getByRole('row').filter({ hasText: '路人丁' });
  await expect(row).toContainText('未报名到场');
  await expect(row.getByRole('checkbox')).toHaveCount(0);
  await expect(stat(page, 'stat-attended')).toHaveText('2');
  await expect(stat(page, 'stat-walkin')).toHaveText('1');
  await expect(stat(page, 'stat-registration')).toHaveText('3 / 3');
  await page.getByRole('tablist', { name: '查看方式' }).getByRole('tab', { name: /^到场名单/ }).click();
  await expect(page.getByRole('table', { name: '报名名单' })).toContainText('路人丁');

  // 访客状态不受补记影响：开始前看，3 人报名、上限 3 仍是“已满”，补记不占名额也不改变状态
  const v = await asVisitor(`${month}-12T10:00:00+08:00`);
  expect((await (await v.get(`/api/sessions/${s.id}`)).json()).status).toBe('full');
  await v.dispose();

  await page.getByRole('row').filter({ hasText: '路人丁' }).getByRole('button', { name: '删除' }).click();
  const dlg = page.getByRole('dialog', { name: '删除这条补记吗？' });
  await dlg.getByRole('button', { name: '再想想' }).click();
  await expect(page.getByRole('row').filter({ hasText: '路人丁' })).toHaveCount(1);
  await page.getByRole('row').filter({ hasText: '路人丁' }).getByRole('button', { name: '删除' }).click();
  await page.getByRole('dialog', { name: '删除这条补记吗？' }).getByRole('button', { name: '确定删除' }).click();
  await expect(page.getByRole('row').filter({ hasText: '路人丁' })).toHaveCount(0);
  await expect(stat(page, 'stat-attended')).toHaveText('1');
});

test('FR-031 按手机号查找 → 只剩匹配的人', async ({ page, context, tm }) => {
  const { s, people } = await prepare(tm, context);
  await page.goto(`/admin/session?id=${s.id}`);
  await page.getByRole('searchbox', { name: '按姓名或手机号查找' }).fill(people[1][1]);
  const table = page.getByRole('table', { name: '报名名单' });
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('测试乙');
});

test('FR-037 手机宽度 390×844：首页、报名页、名单页没有横向滚动（名单表格容器内可横向滚动）', async ({ page, context, tm }) => {
  const { s } = await prepare(tm, context);
  await page.setViewportSize({ width: 390, height: 844 });
  const noHScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/');
  await expect(page.getByRole('region', { name: '下一场讨论' })).toBeVisible();
  await noHScroll();
  await setClock(context, `${s.date}T09:00:00+08:00`);
  await page.goto(`/signup?session=${s.id}`);
  await expect(page.getByRole('form', { name: '报名表' })).toBeVisible();
  await noHScroll();
  await page.goto(`/admin/session?id=${s.id}`);
  await expect(page.getByRole('table', { name: '报名名单' })).toBeVisible();
  await noHScroll();
  const wrap = page.getByRole('tabpanel');
  expect(await wrap.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto')).toBe(true);
});
