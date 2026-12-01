// AC1、AC2：访客浏览（FR-001–FR-008）。
import { test, expect, setClock, session } from './fixtures.mjs';

test('AC1 当月两场：首页显示书名、作者、两场日期时间地点；下一场是最近一场；没有人数与名额', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  await tm.createMonth({
    month,
    bookTitle: '活着',
    bookAuthor: '余华',
    sessions: [
      session(`${month}-13`, '14:00', '16:30', { location: '城市书房 二楼活动室' }),
      session(`${month}-27`, '19:00', '21:00', { location: '半山咖啡 后院包间' }),
    ],
  });
  await setClock(context, `${month}-02T10:00:00+08:00`);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '《活着》' })).toBeVisible();
  await expect(page.getByText('余华 著')).toBeVisible();
  const card1 = page.getByRole('article', { name: '第 1 场' });
  const card2 = page.getByRole('article', { name: '第 2 场' });
  await expect(card1).toContainText(`${month}-13 14:00–16:30`);
  await expect(card1).toContainText('城市书房 二楼活动室');
  await expect(card1).toContainText('可报名');
  await expect(card2).toContainText(`${month}-27 19:00–21:00`);
  await expect(card2).toContainText('半山咖啡 后院包间');
  const hero = page.getByRole('region', { name: '下一场讨论' });
  await expect(hero).toContainText(`${month}-13 14:00–16:30`);
  await expect(hero.getByRole('link', { name: '立即报名' })).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/\d+\s*\/\s*20|剩余|名额：|人数上限/);
});

test('FR-003 本月未发布、下个月有场次：说明本月尚未发布，下一场取下个月', async ({ page, context, tm }) => {
  const month = tm.testMonth();
  const next = tm.nextOf(month);
  await tm.createMonth({ month: next, bookTitle: '人类简史', bookAuthor: '尤瓦尔·赫拉利', sessions: [session(`${next}-17`)] });
  await setClock(context, `${month}-05T10:00:00+08:00`);
  await page.goto('/');
  await expect(page.getByText('本月书目尚未发布')).toBeVisible();
  const hero = page.getByRole('region', { name: '下一场讨论' });
  await expect(hero).toContainText(`${next}-17 14:00–16:30`);
  await expect(hero).toContainText('人类简史');
  await expect(page.getByRole('link', { name: /查看/ }).first()).toBeVisible();
});

test('FR-001 时钟拨到 9999-12-31 23:59：近期还没有安排线下讨论', async ({ page, context }) => {
  await setClock(context, '9999-12-31T23:59:00+08:00');
  await page.goto('/');
  await expect(page.getByRole('region', { name: '下一场讨论' })).toContainText('近期还没有安排线下讨论');
});

test('AC2 往期、预告可见且标记正确，草稿不可见；月份详情可打开；草稿详情显示不存在或尚未发布', async ({ page, context, tm }) => {
  const cur = tm.testMonth();
  const past = tm.prevOf(cur);
  const upcoming = tm.nextOf(cur);
  await tm.createMonth({ month: past, bookTitle: '往期之书', sessions: [session(`${past}-20`)] });
  await tm.createMonth({ month: upcoming, bookTitle: '预告之书', sessions: [session(`${upcoming}-10`), session(`${upcoming}-24`)] });
  await tm.createMonth({ month: cur, bookTitle: '草稿之书', status: 'draft', sessions: [session(`${cur}-15`)] });
  await setClock(context, `${cur}-05T10:00:00+08:00`);
  await page.goto('/months');
  const label = (m) => `${m.slice(0, 4)}年${Number(m.slice(5))}月`;
  const rowPast = page.getByRole('listitem').filter({ hasText: label(past) });
  const rowUp = page.getByRole('listitem').filter({ hasText: label(upcoming) });
  await expect(rowPast).toContainText('往期之书');
  await expect(rowPast).toContainText('往期');
  await expect(rowPast).toContainText('1 场线下讨论');
  await expect(rowUp).toContainText('预告之书');
  await expect(rowUp).toContainText('预告');
  await expect(rowUp).toContainText('2 场线下讨论');
  await expect(page.getByText('草稿之书')).toHaveCount(0);

  await rowPast.getByRole('link', { name: /查看/ }).click();
  await expect(page.getByRole('heading', { name: '《往期之书》' })).toBeVisible();
  await expect(page.getByRole('article', { name: '第 1 场' })).toContainText('已结束');
  await expect(page.getByRole('article', { name: '第 1 场' }).getByRole('link')).toHaveCount(0);

  await page.goto(`/month?m=${cur}`);
  await expect(page.getByText('这个月份不存在或尚未发布')).toBeVisible();
  await expect(page.getByText('草稿之书')).toHaveCount(0);
});
