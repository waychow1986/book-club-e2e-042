// FR-035 / 项目规范：所有按钮文字都在按钮清单内（动词、不超过四个字）；“新增月份”“编辑”是链接；查看方式是 tab。
import { test, expect, setClock, session, randomName, randomPhone } from './fixtures.mjs';

const BUTTONS = ['提交报名', '取消报名', '再想想', '确定取消', '登录', '退出', '添加一场', '删除', '保存', '补记到场', '确定删除'];

async function collect(page, seen) {
  const names = await page.getByRole('button').evaluateAll((els) =>
    els.filter((e) => e.offsetParent !== null || e.closest('dialog[open]')).map((e) => (e.getAttribute('aria-label') || e.textContent).trim()),
  );
  for (const n of names) seen.add(n);
}

test('全部页面与弹窗状态的按钮都在清单内；新增月份、编辑是链接；查看方式是 tab', async ({ page, context, tm }) => {
  const seen = new Set();
  const month = tm.testMonth();
  const now = `${month}-02T10:00:00+08:00`;
  const m = await tm.createMonth({ month, sessions: [session(`${month}-13`), session(`${month}-27`, '19:00', '21:00', { capacity: 1 })] });
  const [s1, s2] = m.sessions;
  const phone = randomPhone();
  await tm.register(s2.id, randomName(), phone, now);
  await tm.org.post(`/api/admin/sessions/${s1.id}/walkins`, { data: { name: '路人' } });
  await setClock(context, now);

  for (const path of ['/', '/months', `/month?m=${month}`, `/signup?session=${s1.id}`, `/signup?session=${s2.id}`, '/cancel', '/admin/login']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await collect(page, seen);
  }
  // 报名出错状态
  await page.goto(`/signup?session=${s1.id}`);
  await page.getByRole('button', { name: '提交报名' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await collect(page, seen);
  // 取消确认弹窗
  await page.goto(`/cancel?session=${s2.id}`);
  await page.getByRole('textbox', { name: '报名时填写的手机号' }).fill(phone);
  await page.getByRole('button', { name: '取消报名' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await collect(page, seen);

  // 后台
  await tm.loginBrowser();
  for (const path of ['/admin', `/admin/month?m=${month}`, '/admin/month?new=1', `/admin/session?id=${s1.id}`]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await collect(page, seen);
  }
  await page.goto(`/admin/session?id=${s1.id}`);
  await expect(page.getByRole('tablist', { name: '查看方式' }).getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('tablist', { name: '查看方式' }).getByRole('button')).toHaveCount(0);
  await page.getByRole('row').filter({ hasText: '路人' }).getByRole('button', { name: '删除' }).click();
  await expect(page.getByRole('dialog', { name: '删除这条补记吗？' })).toBeVisible();
  await collect(page, seen);

  await page.goto('/admin');
  await expect(page.getByRole('link', { name: '新增月份' })).toBeVisible();
  await expect(page.getByRole('button', { name: '新增月份' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /编辑/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /编辑/ })).toHaveCount(0);

  for (const name of seen) {
    expect(BUTTONS, `按钮“${name}”不在清单内`).toContain(name);
    expect([...name].length).toBeLessThanOrEqual(4);
  }
  expect(seen.size).toBeGreaterThanOrEqual(8);
});
