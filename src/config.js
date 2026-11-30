// 只从环境变量读配置（编码计划 §2 序 2）。缺少必需项时抛出 ConfigError，只带变量名，不带取值。
import { parseAccounts } from './auth.js';

export class ConfigError extends Error {
  constructor(msg, code = 'CONFIG_INVALID') {
    super(msg);
    this.code = code;
  }
}

const MIN_TOKEN = 32;

export function loadConfig(env = process.env) {
  const missing = [];
  const need = (name) => {
    const v = env[name];
    if (v === undefined || v === '') missing.push(name);
    return v;
  };
  const address = need('AIDH_DEP_DB_ADDRESS');
  const database = need('AIDH_DEP_DB_DATABASE');
  const user = need('AIDH_DEP_DB_USER');
  const password = need('AIDH_DEP_DB_PASSWORD');
  const accountsRaw = need('AIDH_SECRET_ORGANIZER_ACCOUNTS');
  if (missing.length) throw new ConfigError('缺少环境变量：' + missing.join('、'), 'CONFIG_MISSING');

  const authMode = (env.AIDH_DEP_DB_AUTH_MODE || 'credential').trim();
  if (authMode !== 'credential') throw new ConfigError('不支持的数据库认证方式 AIDH_DEP_DB_AUTH_MODE', 'CONFIG_INVALID');

  const idx = address.lastIndexOf(':');
  const host = (idx > 0 ? address.slice(0, idx) : address).replace(/^\[|\]$/g, '');
  const port = idx > 0 ? Number(address.slice(idx + 1)) : 5432;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError('AIDH_DEP_DB_ADDRESS 格式不正确', 'CONFIG_INVALID');
  }
  const sslmode = (env.AIDH_DEP_DB_SSLMODE || 'disable').trim().toLowerCase();

  let accounts;
  try {
    accounts = parseAccounts(accountsRaw);
  } catch {
    throw new ConfigError('ORGANIZER_ACCOUNTS 格式不正确', 'CONFIG_INVALID');
  }

  const token = env.AIDH_SECRET_TEST_HOOKS_TOKEN || '';
  if (token && token.length < MIN_TOKEN) {
    throw new ConfigError('TEST_HOOKS_TOKEN 太短（至少 32 位）', 'CONFIG_INVALID');
  }
  const testHooksEnabled = token.length >= MIN_TOKEN;

  return {
    port: Number(env.PORT || 8080),
    db: {
      host,
      port,
      database,
      user,
      password,
      ssl: sslmode === 'require' ? { rejectUnauthorized: true } : false,
      max: 10,
    },
    accounts,
    testHooksEnabled,
    testHooksToken: testHooksEnabled ? token : null,
  };
}
