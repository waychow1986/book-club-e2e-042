// 数据库连接池与迁移（编码计划 §2 序 4）。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

// bigint（int8）与 count(*) 转成 JS number：本应用的编号与计数都远小于 2^53。
pg.types.setTypeParser(20, (v) => Number(v));

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** dbConfig 可带 schema（只用于集成测试：每次运行独立 schema）。 */
export function createPool(dbConfig) {
  const { schema, ...rest } = dbConfig;
  const opts = { ...rest, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000 };
  if (schema) opts.options = `-c search_path=${schema}`;
  const pool = new pg.Pool(opts);
  // 空闲连接出错时不让进程崩溃；错误由下一次查询暴露并经 safeErr 记录。
  pool.on('error', () => {});
  return pool;
}

export async function withTx(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** 在事务中按文件名顺序执行未执行过的迁移。多实例同时启动时由 advisory lock 串行。 */
export async function migrate(pool) {
  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  await withTx(pool, async (c) => {
    await c.query('select pg_advisory_xact_lock(724100231)');
    await c.query(
      'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
    );
    const { rows } = await c.query('select name from schema_migrations');
    const done = new Set(rows.map((r) => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      await c.query(await fs.readFile(path.join(MIGRATIONS_DIR, f), 'utf8'));
      await c.query('insert into schema_migrations (name) values ($1)', [f]);
    }
  });
}
