// 组装应用：接口、静态页面、统一错误出口（编码计划 §2 序 11、§4.1）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { LogController } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { loggerOptions, safeErr } from './logger.js';
import { ApiError } from './errors.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import pageRoutes from './routes/pages.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const INTERNAL = { error: '服务暂时不可用，请稍后再试', code: 'INTERNAL' };

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'same-origin',
  'content-security-policy':
    "default-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err.validation) return new ApiError(400, 'BAD_REQUEST', '请求格式不正确');
  switch (err.code) {
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求须为 application/json');
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return new ApiError(413, 'PAYLOAD_TOO_LARGE', '请求内容太大');
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
    case 'FST_ERR_CTP_INVALID_JSON_BODY':
    case 'FST_ERR_CTP_INVALID_CONTENT_LENGTH':
      return new ApiError(400, 'BAD_REQUEST', '请求格式不正确');
    default:
      if (err.statusCode === 400 && err instanceof SyntaxError) return new ApiError(400, 'BAD_REQUEST', '请求格式不正确');
      return null;
  }
}

/**
 * config：loadConfig() 的结果；deps.db：pg 连接池；opts.logStream：测试中捕获日志用。
 */
export async function buildApp(config, deps, opts = {}) {
  const app = Fastify({
    logger: loggerOptions({ level: opts.logLevel || 'info', stream: opts.logStream }),
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: true,
    bodyLimit: 64 * 1024,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false, useDefaults: false, allErrors: false } },
  });
  app.decorate('db', deps.db);
  app.decorate('config', config);

  // 只接受 JSON 请求体：去掉 Fastify 默认的 text/plain 解析器，跨站表单因此发不出可被接受的写请求。
  app.removeContentTypeParser('text/plain');

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.headers(SECURITY_HEADERS);
    return payload;
  });
  // 请求日志只记方法、路由模板、状态码、耗时；不记查询串、请求体、Cookie、测试头。
  app.addHook('onResponse', async (req, reply) => {
    req.log.info(
      { method: req.method, route: req.routeOptions.url || 'unknown', statusCode: reply.statusCode, ms: Math.round(reply.elapsedTime) },
      'request completed',
    );
  });

  app.setErrorHandler((err, req, reply) => {
    const api = toApiError(err);
    if (api) {
      req.log.info({ code: api.code, route: req.routeOptions.url }, 'request rejected');
      const body = { error: api.error, code: api.code };
      if (api.code === 'VALIDATION_FAILED' && api.fields) body.fields = api.fields;
      return reply.code(api.status).type('application/json; charset=utf-8').send(body);
    }
    req.log.error({ err: safeErr(err), route: req.routeOptions.url }, 'unhandled error');
    return reply.code(500).type('application/json; charset=utf-8').send(INTERNAL);
  });

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url === '/api' || req.method !== 'GET') {
      return reply.code(404).type('application/json; charset=utf-8').send({ error: '没有这个接口', code: 'NOT_FOUND' });
    }
    return reply.code(404).type('text/html; charset=utf-8').sendFile('404.html');
  });

  await app.register(fastifyCookie);

  if (config.testHooksEnabled) {
    const { registerTestHooks } = await import('./test-hooks.js');
    registerTestHooks(app, config.testHooksToken);
  }

  app.get('/healthz', async (req, reply) => {
    try {
      await app.db.query('select 1');
      return { status: 'ok' };
    } catch (e) {
      req.log.warn({ code: 'DB_UNAVAILABLE', err: safeErr(e) }, 'database unavailable');
      return reply.code(503).send({ error: '数据库不可用', code: 'DB_UNAVAILABLE' });
    }
  });

  await app.register(fastifyStatic, { root: PUBLIC_DIR, index: false, wildcard: true, cacheControl: true, maxAge: 0 });
  await app.register(publicRoutes, { prefix: '/api' });
  await app.register(adminRoutes, { prefix: '/api/admin' });
  await app.register(pageRoutes);

  return app;
}
