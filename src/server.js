// 进程入口：读配置 → 连库并迁移 → 监听端口；SIGTERM 时优雅退出。
import { loadConfig } from './config.js';
import { createPool, migrate } from './db.js';
import { buildApp } from './app.js';
import { safeErr } from './logger.js';

// 启动阶段（还没有 Fastify 日志器时）写与 pino 相同形状的 JSON 行。
const log = {
  write(level, obj, msg) {
    process.stdout.write(JSON.stringify({ level, time: Date.now(), ...obj, msg }) + '\n');
  },
  fatal(obj, msg) { this.write('fatal', obj, msg); },
  info(obj, msg) { this.write('info', obj, msg); },
};

function die(msg, err, code) {
  log.fatal({ err: err ? safeErr(err) : undefined, code }, msg);
  process.exit(1);
}

process.on('uncaughtException', (e) => die('uncaught exception', e));
process.on('unhandledRejection', (e) => die('unhandled rejection', e));

let config;
try {
  config = loadConfig();
} catch (e) {
  // ConfigError 的说明只含变量名，不含取值。
  die(e.code === 'CONFIG_MISSING' || e.code === 'CONFIG_INVALID' ? e.message : 'configuration error', e, e.code);
}

const pool = createPool(config.db);
try {
  await migrate(pool);
} catch (e) {
  die('database migration failed', e, 'DB_MIGRATION_FAILED');
}

const app = await buildApp(config, { db: pool });
try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
} catch (e) {
  die('listen failed', e);
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, async () => {
    log.info({ signal: sig }, 'shutting down');
    await app.close().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(0);
  });
}
