// 运行前：确认测试入口可用，并删除上次中断留下的 2200 年以后的测试月份。
import { asOrganizer, cleanupMonth, asVisitor } from './fixtures.mjs';

export default async function globalSetup() {
  const probe = await asVisitor('2345-06-10T10:00:00+08:00');
  const home = await probe.get('/api/home');
  const body = await home.json();
  await probe.dispose();
  if (home.status() !== 200 || body.currentMonth !== '2345-06') {
    throw new Error('测试时钟不可用：服务没有开放测试入口（TEST_HOOKS_TOKEN 未注入服务或与用例使用的值不同）');
  }
  const org = await asOrganizer();
  const r = await org.get('/api/admin/months');
  const { months } = await r.json();
  for (const m of months) if (Number(m.month.slice(0, 4)) >= 2200) await cleanupMonth(m.month);
  await org.dispose();
}
