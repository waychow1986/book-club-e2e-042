// AC3–AC6、FR-015、FR-016：报名。
import { test, expect, setClock, session, randomName, randomPhone, asVisitor } from './fixtures.mjs';

async function openMonth(tm, context, opts = {}) {
  const month = tm.testMonth();
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`, '14:00', '16:30', { capacity: opts.capacity ?? 20 }), session(`${month}-27`)] });
  const now = `${month}-02T10:00:00+08:00`;
  await setClock(context, now);
  return { month, now, s: m.sessions[0], s2: m.sessions[1] };
}

async function fill(page, name, phone) {
  const form = page.getByRole('form', { name: '报名表' });
  await form.getByLabel('姓名').fill(name);
  await form.getByLabel('手机号').fill(phone);
  await form.getByRole('button', { name: '提交报名' }).click();
}

test('AC3 不登录填写姓名手机号 → 报名成功、手机号打码；组织者名单可见姓名与完整手机号', async ({ page, context, tm }) => {
  const { s } = await openMonth(tm, context);
  const name = randomName();
  const phone = randomPhone();
  await page.goto('/');
  await page.getByRole('region', { name: '下一场讨论' }).getByRole('link', { name: '立即报名' }).click();
  await expect(page).toHaveURL(new RegExp(`/signup\\?session=${s.id}$`));
  await fill(page, name, phone);
  await expect(page.getByRole('heading', { level: 1, name: '报名成功' })).toBeVisible();
  await expect(page.getByText(`报名手机号：${phone.slice(0, 3)}****${phone.slice(7)}`)).toBeVisible();
  await expect(page.getByText('不会发送短信或邮件', { exact: false })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(phone);
  const ro = await tm.roster(s.id);
  expect(ro.entries.map((e) => [e.name, e.phone])).toEqual([[name, phone]]);
});

test('AC4 同一手机号再报同一场 → 告知已报名，名单仍 1 条', async ({ page, context, tm }) => {
  const { s, now } = await openMonth(tm, context);
  const phone = randomPhone();
  expect((await tm.register(s.id, randomName(), phone, now)).status).toBe(201);
  await page.goto(`/signup?session=${s.id}`);
  await fill(page, randomName(), phone);
  await expect(page.getByRole('alert')).toContainText('该手机号已经报名过这一场');
  expect((await tm.roster(s.id)).entries).toHaveLength(1);
});

test('AC5 姓名为空 / 手机号 12345 → 对应输入项旁出现说明，名单不增加', async ({ page, context, tm }) => {
  const { s } = await openMonth(tm, context);
  await page.goto(`/signup?session=${s.id}`);
  await fill(page, '', '12345');
  await expect(page.getByRole('alert')).toContainText('有 2 处需要修改');
  const form = page.getByRole('form', { name: '报名表' });
  await expect(form.getByLabel('姓名')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByLabel('姓名')).toHaveAccessibleDescription(/请填写姓名/);
  await expect(form.getByLabel('手机号')).toHaveAccessibleDescription(/请填写有效的 11 位手机号码/);
  await expect(form.getByLabel('手机号')).toHaveValue('12345');
  // 绕过页面直接提交，服务端同样拒绝
  const v = await asVisitor();
  const r = await v.post(`/api/sessions/${s.id}/registrations`, { data: { name: '', phone: '12345' } });
  expect(r.status()).toBe(400);
  expect((await r.json()).fields).toEqual({ name: 'NAME_REQUIRED', phone: 'PHONE_INVALID' });
  expect((await tm.roster(s.id)).entries).toHaveLength(0);
});

test('AC6 上限 2：报满后访客显示已满、没有报名入口与候补；接口返回 SESSION_FULL；名单仍 2 人', async ({ page, context, tm }) => {
  const { s, month, now } = await openMonth(tm, context, { capacity: 2 });
  await tm.register(s.id, randomName(), randomPhone(), now);
  await tm.register(s.id, randomName(), randomPhone(), now);
  await page.goto(`/month?m=${month}`);
  const card = page.getByRole('article', { name: '第 1 场' });
  await expect(card).toContainText('已满');
  await expect(card).toContainText('不设候补');
  await expect(card.getByRole('link', { name: '报名', exact: true })).toHaveCount(0);
  await expect(card.getByRole('link', { name: '取消我的报名' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('候补排队');
  await page.goto(`/signup?session=${s.id}`);
  await expect(page.getByText('这一场已经报满，不设候补')).toBeVisible();
  await expect(page.getByRole('form', { name: '报名表' })).toHaveCount(0);
  const r = await tm.register(s.id, randomName(), randomPhone(), now);
  expect(r.body.code).toBe('SESSION_FULL');
  expect((await tm.roster(s.id)).stats.registrationCount).toBe(2);
});

test('FR-015 打开报名页后名额被别人报走 → 提交时显示最后的名额刚被报走', async ({ page, context, tm }) => {
  const { s, now } = await openMonth(tm, context, { capacity: 1 });
  await page.goto(`/signup?session=${s.id}`);
  await expect(page.getByRole('form', { name: '报名表' })).toBeVisible();
  await tm.register(s.id, randomName(), randomPhone(), now);
  await fill(page, randomName(), randomPhone());
  await expect(page.getByText('最后的名额刚被报走，这次报名没有成功')).toBeVisible();
  await expect(page.getByRole('link', { name: /第 2 场/ })).toBeVisible();
  expect((await tm.roster(s.id)).entries).toHaveLength(1);
});

test('FR-016 时钟拨到开始之后：卡片显示已结束、没有报名与取消入口；接口返回 SESSION_STARTED', async ({ page, context, tm }) => {
  const { s, month } = await openMonth(tm, context);
  const after = `${month}-13T14:00:00+08:00`;
  await setClock(context, after);
  await page.goto(`/month?m=${month}`);
  const card = page.getByRole('article', { name: '第 1 场' });
  await expect(card).toContainText('已结束');
  await expect(card.getByRole('link')).toHaveCount(0);
  await page.goto(`/signup?session=${s.id}`);
  await expect(page.getByText('报名已截止')).toBeVisible();
  expect((await tm.register(s.id, randomName(), randomPhone(), after)).body.code).toBe('SESSION_STARTED');
});
