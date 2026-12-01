// AC12、AC6、FR-024–FR-028：书目与场次维护。
import { test, expect, setClock, session, randomName, randomPhone } from './fixtures.mjs';

const label = (m) => `${m.slice(0, 4)}年${Number(m.slice(5))}月`;

async function fillSession(group, s) {
  await group.getByLabel('日期').fill(s.date);
  await group.getByLabel('开始时间').fill(s.startTime);
  await group.getByLabel('结束时间').fill(s.endTime);
  await group.getByLabel('地点').fill(s.location);
  await group.getByLabel('人数上限').fill(String(s.capacity));
}

test('AC12 新增月份（两场，已发布）→ 访客可见；修改书名、地点、时间、上限并新增第三场 → 访客看到新内容', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  await tm.loginBrowser();
  await setClock(context, `${month}-02T10:00:00+08:00`);
  await page.goto('/admin');
  await page.getByRole('link', { name: '新增月份' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '新增月份' })).toBeVisible();
  await expect(page.getByRole('note').filter({ hasText: '修改日期、时间、地点不会通知已报名的人（本网站不发短信或邮件），请自行告知。' })).toBeVisible();
  await page.getByLabel('月份').fill(month);
  await page.getByLabel('书名').fill('额尔古纳河右岸');
  await page.getByLabel('作者').fill('迟子建');
  await fillSession(page.getByRole('group', { name: '第 1 场' }), { date: `${month}-13`, startTime: '14:00', endTime: '16:30', location: '城市书房', capacity: 20 });
  await page.getByRole('button', { name: '添加一场' }).click();
  await fillSession(page.getByRole('group', { name: '第 2 场' }), { date: `${month}-27`, startTime: '19:00', endTime: '21:00', location: '半山咖啡', capacity: 15 });
  await page.getByRole('radio', { name: '已发布' }).check();
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL(new RegExp(`/admin\\?saved=${month}`));
  await expect(page.getByText(`已保存 ${label(month)} 的书目和场次`)).toBeVisible();

  await page.goto(`/month?m=${month}`);
  await expect(page.getByRole('heading', { name: '《额尔古纳河右岸》' })).toBeVisible();
  await expect(page.getByRole('article', { name: '第 2 场' })).toContainText(`${month}-27 19:00–21:00`);

  await page.goto('/admin');
  await page.getByRole('region', { name: label(month) }).getByRole('link', { name: /编辑/ }).click();
  await expect(page.getByRole('note').filter({ hasText: '修改日期、时间、地点不会通知已报名的人' })).toBeVisible();
  await page.getByLabel('书名').fill('百年孤独');
  await page.getByLabel('作者').fill('加西亚·马尔克斯');
  const g1 = page.getByRole('group', { name: '第 1 场' });
  await g1.getByLabel('开始时间').fill('15:00');
  await g1.getByLabel('结束时间').fill('17:00');
  await g1.getByLabel('地点').fill('市图书馆 3 楼报告厅');
  await g1.getByLabel('人数上限').fill('60');
  await page.getByRole('button', { name: '添加一场' }).click();
  await fillSession(page.getByRole('group', { name: '第 3 场' }), { date: `${month}-28`, startTime: '10:00', endTime: '12:00', location: '城市书房', capacity: 10 });
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL(/\/admin\?saved=/);

  await page.goto(`/month?m=${month}`);
  await expect(page.getByRole('heading', { name: '《百年孤独》' })).toBeVisible();
  await expect(page.getByText('加西亚·马尔克斯 著')).toBeVisible();
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText(`${month}-13 15:00–17:00`);
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText('市图书馆 3 楼报告厅');
  await expect(page.getByRole('article', { name: '第 3 场' })).toContainText(`${month}-28 10:00–12:00`);
  const admin = await (await tm.org.get(`/api/admin/months/${month}`)).json();
  expect(admin.sessions.map((s) => s.capacity)).toEqual([60, 15, 10]);
});

test('FR-026 书名空、结束早于开始、上限 0 → 整次不生效，每处标明原因', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  await tm.createMonth({ month, sessions: [session(`${month}-13`)] });
  await tm.loginBrowser();
  await setClock(context, `${month}-02T10:00:00+08:00`);
  await page.goto(`/admin/month?m=${month}`);
  await page.getByLabel('书名').fill('');
  const g = page.getByRole('group', { name: '第 1 场' });
  await g.getByLabel('结束时间').fill('13:00');
  await g.getByLabel('人数上限').fill('0');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('alert')).toContainText('有 3 处需要修改');
  await expect(page.getByLabel('书名')).toHaveAccessibleDescription(/请填写书名/);
  await expect(g.getByLabel('结束时间')).toHaveAccessibleDescription(/结束时间须晚于开始时间/);
  await expect(g.getByLabel('人数上限')).toHaveAccessibleDescription(/人数上限须为 1–200 的整数/);
  const after = await (await tm.org.get(`/api/admin/months/${month}`)).json();
  expect(after.bookTitle).toBe('额尔古纳河右岸');
  expect(after.sessions[0].endTime).toBe('16:30');
  expect(after.sessions[0].capacity).toBe(20);
});

test('FR-025 / BR-8 有报名的场次、只有补记的场次不能删除；都没有的可以删除', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  const now = `${month}-02T10:00:00+08:00`;
  const m = await tm.createMonth({ month, sessions: [session(`${month}-10`), session(`${month}-20`), session(`${month}-25`)] });
  const [a, b, c] = m.sessions;
  await tm.register(a.id, randomName(), randomPhone(), now);
  await tm.org.post(`/api/admin/sessions/${b.id}/walkins`, { data: { name: '路人乙' } });
  await tm.loginBrowser();
  await setClock(context, now);
  await page.goto(`/admin/month?m=${month}`);
  const g1 = page.getByRole('group', { name: '第 1 场' });
  const g2 = page.getByRole('group', { name: '第 2 场' });
  const g3 = page.getByRole('group', { name: '第 3 场' });
  await expect(g1).toContainText('已有 1 人报名，不能删除');
  await expect(g1.getByRole('button', { name: '删除' })).toHaveCount(0);
  await expect(g2).toContainText('已有到场记录，不能删除');
  await expect(g2.getByRole('button', { name: '删除' })).toHaveCount(0);

  const keep = (s) => ({ id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, location: s.location, capacity: s.capacity });
  const base = { bookTitle: '额尔古纳河右岸', bookAuthor: '迟子建', status: 'published' };
  const r1 = await tm.org.put(`/api/admin/months/${month}`, { data: { ...base, sessions: [keep(b), keep(c)] } });
  expect(r1.status()).toBe(409);
  expect((await r1.json()).code).toBe('SESSION_HAS_REGISTRATIONS');
  const r2 = await tm.org.put(`/api/admin/months/${month}`, { data: { ...base, sessions: [keep(a), keep(c)] } });
  expect(r2.status()).toBe(409);
  expect((await r2.json()).code).toBe('SESSION_HAS_ATTENDANCE');
  expect((await tm.roster(b.id)).entries.map((e) => e.name)).toEqual(['路人乙']);

  await g3.getByRole('button', { name: '删除' }).click();
  await expect(page.getByRole('group', { name: '第 3 场' })).toHaveCount(0);
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL(/\/admin\?saved=/);
  const after = await (await tm.org.get(`/api/admin/months/${month}`)).json();
  expect(after.sessions.map((s) => s.id)).toEqual([a.id, b.id]);
});

test('FR-027 上限改为小于已报名人数 → 保存前提示，保存后访客显示已满，已有报名保留', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  const now = `${month}-02T10:00:00+08:00`;
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`, '14:00', '16:30', { capacity: 5 })] });
  for (let i = 0; i < 3; i++) await tm.register(m.sessions[0].id, randomName(), randomPhone(), now);
  await tm.loginBrowser();
  await setClock(context, now);
  await page.goto(`/admin/month?m=${month}`);
  const g = page.getByRole('group', { name: '第 1 场' });
  await g.getByLabel('人数上限').fill('2');
  await expect(g.getByRole('status')).toContainText('已有 3 人报名，上限改为 2 后不再接受新报名，已有报名保留');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL(/\/admin\?saved=/);
  await page.goto(`/month?m=${month}`);
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText('已满');
  expect((await tm.roster(m.sessions[0].id)).stats.registrationCount).toBe(3);
});

test('FR-028 已发布改草稿 → 访客页面看不到；重复新增同一月份 → MONTH_EXISTS', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  await tm.createMonth({ month, bookTitle: '将改草稿', sessions: [session(`${month}-13`)] });
  await tm.loginBrowser();
  await setClock(context, `${month}-02T10:00:00+08:00`);
  await page.goto(`/admin/month?m=${month}`);
  await page.getByRole('radio', { name: '草稿' }).check();
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL(/\/admin\?saved=/);
  await expect(page.getByRole('region', { name: label(month) })).toContainText('访客看不到');
  await page.goto('/months');
  await expect(page.getByText('将改草稿')).toHaveCount(0);
  await page.goto(`/month?m=${month}`);
  await expect(page.getByText('这个月份不存在或尚未发布')).toBeVisible();

  await page.goto('/admin/month?new=1');
  await page.getByLabel('月份').fill(month);
  await page.getByLabel('书名').fill('重复');
  await page.getByLabel('作者').fill('某人');
  await fillSession(page.getByRole('group', { name: '第 1 场' }), { date: `${month}-20`, startTime: '14:00', endTime: '16:00', location: '某地', capacity: 10 });
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('alert')).toContainText('这个月份已经有书目，请到该月编辑');
  await expect(page.getByLabel('书名')).toHaveValue('重复');
});
