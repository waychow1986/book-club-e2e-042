// 只在测试环境开放的入口（编码计划 §6.3）：测试时钟请求头与测试数据清理接口。
// 只有配置了 32 位以上的 TEST_HOOKS_TOKEN 时 app.js 才动态加载本模块；否则这两个入口根本不挂到服务上。
import crypto from 'node:crypto';
import { ApiError } from './errors.js';
import { withTx } from './db.js';

const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function tokenOk(expected, given) {
  if (typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(given).digest();
  return crypto.timingSafeEqual(a, b) && given === expected;
}

export function registerTestHooks(app, token) {
  app.log.warn({ code: 'TEST_HOOKS_ENABLED' }, 'test hooks enabled');

  // 测试时钟：令牌正确时，本次请求的“当前时间”取 X-Test-Now。
  app.addHook('onRequest', async (req) => {
    const nowHeader = req.headers['x-test-now'];
    if (nowHeader === undefined) return;
    if (!tokenOk(token, req.headers['x-test-token'])) throw new ApiError(400, 'BAD_TEST_HEADER', '测试请求头不正确');
    const d = new Date(String(nowHeader));
    if (!ISO_WITH_TZ.test(String(nowHeader)) || Number.isNaN(d.getTime())) {
      throw new ApiError(400, 'BAD_TEST_HEADER', '测试请求头不正确');
    }
    req.testNow = d;
  });

  // 测试数据清理：只删年份 ≥ 2200 的月份及其场次、报名、补记。
  app.delete('/api/test/months/:month', async (req, reply) => {
    if (!tokenOk(token, req.headers['x-test-token'])) {
      return reply.code(404).send({ error: '没有这个接口', code: 'NOT_FOUND' });
    }
    const { month } = req.params;
    if (!MONTH_RE.test(month)) throw new ApiError(400, 'BAD_REQUEST', '请求格式不正确');
    if (Number(month.slice(0, 4)) < 2200) throw new ApiError(403, 'FORBIDDEN_MONTH', '只能清理 2200 年及以后的测试月份');
    await withTx(app.db, async (c) => {
      await c.query('delete from walkins where session_id in (select id from sessions where month = $1)', [month]);
      await c.query('delete from registrations where session_id in (select id from sessions where month = $1)', [month]);
      await c.query('delete from sessions where month = $1', [month]);
      await c.query('delete from months where month = $1', [month]);
    });
    return reply.code(204).send();
  });
}
