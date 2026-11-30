// 日志：pino JSON 行，level 输出文字，消息字段 msg。
// 错误对象只经 safeErr 按白名单输出（编码计划 §7.3.1），姓名、手机号、口令、令牌、Cookie 不进日志。

const SQLSTATE = /^[0-9A-Z]{5}$/;
const NODE_CODE = /^E[A-Z0-9_]+$/;
const APP_CODE = /^[A-Z][A-Z0-9_]*$/;
const NAME_ONLY = /^[A-Za-z_][A-Za-z0-9_$.]*$/;

function safeCode(code) {
  if (typeof code !== 'string') return undefined;
  if (SQLSTATE.test(code) || NODE_CODE.test(code) || APP_CODE.test(code)) return code;
  return undefined;
}

function safeName(v) {
  return typeof v === 'string' && v.length <= 63 && NAME_ONLY.test(v) ? v : undefined;
}

function typeOf(err) {
  const ctor = err && err.constructor && err.constructor.name;
  return typeof ctor === 'string' && NAME_ONLY.test(ctor) ? ctor : 'Error';
}

function cause(err, depth) {
  if (!err || typeof err !== 'object' || depth > 3) return undefined;
  const out = { type: typeOf(err) };
  const code = safeCode(err.code);
  if (code) out.code = code;
  const next = cause(err.cause, depth + 1);
  if (next) out.cause = next;
  return out;
}

/** 把任意错误对象变成只含安全字段的对象：不含 message、detail、hint、where 等可能带取值的字段。 */
export function safeErr(err) {
  if (!err || typeof err !== 'object') return { type: typeof err };
  const out = { type: typeOf(err) };
  const code = safeCode(err.code);
  if (code) out.code = code;
  for (const k of ['constraint', 'table', 'column', 'routine']) {
    const v = safeName(err[k]);
    if (v) out[k] = v;
  }
  if (typeof err.stack === 'string') {
    const frames = err.stack.split('\n').filter((l) => l.startsWith('    at '));
    if (frames.length) out.stack = frames.join('\n');
  }
  const c = cause(err.cause, 1);
  if (c) out.cause = c;
  return out;
}

export const REDACT_PATHS = [
  'req.body',
  'req.headers.cookie',
  'req.headers["x-test-token"]',
  'req.headers["x-test-now"]',
  '*.phone',
  '*.name',
  '*.password',
  '*.detail',
  '*.message',
  '*.where',
  '*.hint',
];

/** Fastify / pino 的日志选项。stream 只在测试中传入，用来捕获日志。 */
export function loggerOptions({ level = 'info', stream } = {}) {
  const opts = {
    level,
    messageKey: 'msg',
    formatters: { level: (label) => ({ level: label }) },
    serializers: {
      err: safeErr,
      error: safeErr,
      req: (req) => ({ method: req.method }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    redact: { paths: REDACT_PATHS, censor: '[已隐藏]' },
  };
  if (stream) opts.stream = stream;
  return opts;
}
