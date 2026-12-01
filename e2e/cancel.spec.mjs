// AC7、FR-017–FR-020：取消报名；报过与没报过名，弹窗与结果页逐字相同。
import { test, expect, setClock, session, randomName, asVisitor } from './fixtures.mjs';

async function setup(tm, context, capacity) {
  const month = tm.testMonth();
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`, '14:00', '16:30', { capacity })] });
  const now = `${month}-02T10:00:00+08:00`;
  await setClock(context, now);
  return { month, now, s: m.sessions[0] };
}

/** 走一遍完整取消流程，返回弹窗文本与结果页主体文本。 */
async function cancelFlow(page, sessionId, phone) {
  await page.goto(`/cancel?session=${sessionId}`);
  await expect(page.getByRole('combobox', { name: '要取消哪一场' })).toHaveValue(String(sessionId));
  await page.getByRole('textbox', { name: '报名时填写的手机号' }).fill(phone);
  await page.getByRole('button', { name: '取消报名' }).click();
  const dlg = page.getByRole('dialog', { name: '确定取消报名吗？' });
  await expect(dlg).toBeVisible();
  const dialogText = await dlg.innerText();
  await dlg.getByRole('button', { name: '确定取消' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '已处理取消申请' })).toBeVisible();
  const resultText = await page.locator('main').innerText();
  return { dialogText, resultText };
}

// 同一前缀、同一末四位：打码后相同
function phonePair() {
  const tail = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const mid = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  let a = mid();
  let b = mid();
  while (b === a) b = mid();
  return { registered: `138${a}${tail}`, other: `138${b}${tail}` };
}

test('AC7 已满场次中报名者取消：再想想不变 → 确定取消 → 已处理；名单减 1，访客页恢复可报名', async ({ page, context, tm }) => {
  const { s, month, now } = await setup(tm, context, 1);
  const { registered } = phonePair();
  await tm.register(s.id, randomName(), registered, now);
  await page.goto(`/month?m=${month}`);
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText('已满');

  await page.goto(`/cancel?session=${s.id}`);
  await page.getByRole('textbox', { name: '报名时填写的手机号' }).fill(registered);
  await page.getByRole('button', { name: '取消报名' }).click();
  const dlg = page.getByRole('dialog', { name: '确定取消报名吗？' });
  await expect(dlg).toContainText(`${registered.slice(0, 3)}****${registered.slice(7)}`);
  await dlg.getByRole('button', { name: '再想想' }).click();
  await expect(dlg).toHaveCount(0);
  expect((await tm.roster(s.id)).entries).toHaveLength(1);

  await page.getByRole('button', { name: '取消报名' }).click();
  await page.getByRole('dialog', { name: '确定取消报名吗？' }).getByRole('button', { name: '确定取消' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '已处理取消申请' })).toBeVisible();
  await expect(page.getByText('如果你用这个手机号报过这一场，已经为你取消。')).toBeVisible();
  const ro = await tm.roster(s.id);
  expect(ro.entries).toHaveLength(0);
  expect(ro.stats.registrationCount).toBe(0);
  await page.goto(`/month?m=${month}`);
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText('可报名');
});

for (const capacity of [1, 5]) {
  test(`FR-018 ${capacity === 1 ? '已满' : '未满'}场次：没报过名与报过名的手机号，弹窗与结果页逐字相同`, async ({ page, context, tm }) => {
    const { s, now } = await setup(tm, context, capacity);
    const { registered, other } = phonePair();
    await tm.register(s.id, randomName(), registered, now);

    const a = await cancelFlow(page, s.id, other);
    expect((await tm.roster(s.id)).entries).toHaveLength(1);
    const b = await cancelFlow(page, s.id, registered);
    expect((await tm.roster(s.id)).entries).toHaveLength(0);

    expect(a.dialogText).toBe(b.dialogText);
    expect(a.resultText).toBe(b.resultText);
    for (const word of ['已满', '可报名', '名额已释放', '没有找到', '未报名']) {
      expect(a.resultText).not.toContain(word);
    }
  });
}

test('AC7 / FR-020 时钟拨到开始之后：取消页不列出该场；接口返回 SESSION_STARTED', async ({ page, context, tm }) => {
  const { s, month, now } = await setup(tm, context, 5);
  const { registered } = phonePair();
  await tm.register(s.id, randomName(), registered, now);
  const after = `${month}-13T14:00:00+08:00`;
  await setClock(context, after);
  await page.goto('/cancel');
  const label = `${month.slice(0, 4)}年${Number(month.slice(5))}月`;
  await expect(page.locator('main')).not.toContainText(label);
  await page.goto(`/cancel?session=${s.id}`);
  await expect(page.getByText('这场讨论已经开始，不能再取消报名', { exact: false })).toBeVisible();
  const v = await asVisitor(after);
  const r = await v.post(`/api/sessions/${s.id}/cancellations`, { data: { phone: registered } });
  expect(r.status()).toBe(409);
  expect((await r.json()).code).toBe('SESSION_STARTED');
  expect((await tm.roster(s.id)).entries).toHaveLength(1);
});
