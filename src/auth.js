// 组织者账号与登录会话（编码计划 §4.3、§7.1）。账号来自应用机密，只存 scrypt 散列。
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const HASH_RE = /^scrypt\$N=(\d+),r=(\d+),p=(\d+)\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/;
export const COOKIE_NAME = 'bc_session';
export const SESSION_TTL_MS = 12 * 3600 * 1000;

function parseHash(h) {
  const m = typeof h === 'string' && HASH_RE.exec(h);
  if (!m) return null;
  const [N, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const salt = Buffer.from(m[4], 'base64');
  const key = Buffer.from(m[5], 'base64');
  if (!(N > 1 && (N & (N - 1)) === 0) || r < 1 || p < 1 || salt.length < 8 || key.length < 16) return null;
  return { N, r, p, salt, key };
}

/** 解析 ORGANIZER_ACCOUNTS（JSON 数组）。格式不对时抛错（错误中不带取值）。 */
export function parseAccounts(raw) {
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || list.length === 0) throw new Error('accounts must be a non-empty array');
  const map = new Map();
  for (const a of list) {
    if (!a || typeof a !== 'object') throw new Error('bad account');
    const username = typeof a.username === 'string' ? a.username.trim() : '';
    if (!username || [...username].length > 40 || map.has(username)) throw new Error('bad username');
    const displayName = typeof a.displayName === 'string' && a.displayName.trim() ? a.displayName.trim() : username;
    const hash = parseHash(a.passwordHash);
    if (!hash) throw new Error('bad hash');
    map.set(username, { username, displayName, hash });
  }
  return map;
}

export async function hashPassword(password, { N = 16384, r = 8, p = 1 } = {}) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$N=${N},r=${r},p=${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function verifyHash(password, h) {
  const key = await scrypt(password, h.salt, h.key.length, { N: h.N, r: h.r, p: h.p, maxmem: 256 * 1024 * 1024 });
  return crypto.timingSafeEqual(key, h.key);
}

const DUMMY = parseHash('scrypt$N=16384,r=8,p=1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');

/** 校验用户名与口令。任何一项不合规、用户不存在或口令不对，都返回 null（FR-021 不区分原因）。 */
export async function checkLogin(accounts, username, password) {
  const u = typeof username === 'string' ? username.trim() : '';
  const okShape = Boolean(u) && [...u].length <= 40 && typeof password === 'string' && password.length > 0 && password.length <= 200;
  const acct = okShape ? accounts.get(u) : undefined;
  const ok = await verifyHash(okShape ? password : 'x', acct ? acct.hash : DUMMY);
  return acct && ok ? { username: acct.username, displayName: acct.displayName } : null;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(db, username) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query('delete from organizer_sessions where expires_at < now()');
  await db.query('insert into organizer_sessions (token_hash, username, expires_at) values ($1, $2, $3)', [
    sha256(token),
    username,
    new Date(Date.now() + SESSION_TTL_MS),
  ]);
  return token;
}

export async function findSession(db, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const { rows } = await db.query(
    'select username from organizer_sessions where token_hash = $1 and expires_at > now()',
    [sha256(token)],
  );
  return rows[0] ? rows[0].username : null;
}

export async function deleteSession(db, token) {
  if (typeof token !== 'string') return;
  await db.query('delete from organizer_sessions where token_hash = $1', [sha256(token)]);
}

export const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
  maxAge: SESSION_TTL_MS / 1000,
};
