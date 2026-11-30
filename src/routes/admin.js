// 组织者接口（编码计划 §4.3）。除登录外都要求有效的登录 Cookie，否则 401 且数据不变。
import { ApiError, notFound, validationFailed } from '../errors.js';
import { validateMonthInput, validateWalkin } from '../domain/validate.js';
import { fromBj, isValidMonth, toIso8 } from '../domain/time.js';
import { now as clockNow } from '../clock.js';
import { withTx } from '../db.js';
import { loadMonths, loadSession } from '../queries.js';
import { adminMonth, adminSession, rosterStats } from '../present.js';
import { COOKIE_NAME, checkLogin, cookieOptions, createSession, deleteSession, findSession } from '../auth.js';
import { parseId } from './public.js';

const UNAUTH = () => new ApiError(401, 'UNAUTHENTICATED', '请先以组织者身份登录');
const MONTH_NOT_FOUND = () => notFound('MONTH_NOT_FOUND', '这个月份不存在');
const SESSION_NOT_FOUND = () => notFound('SESSION_NOT_FOUND', '这一场不存在');

const str = { type: 'string' };
const sessionInput = (withId) => ({
  type: 'object',
  required: ['date', 'startTime', 'endTime', 'location', 'capacity'],
  additionalProperties: false,
  properties: {
    ...(withId ? { id: { type: 'integer', minimum: 1 } } : {}),
    date: str,
    startTime: str,
    endTime: str,
    location: str,
    capacity: { type: ['number', 'null'] },
  },
});
const monthInput = (isNew) => ({
  type: 'object',
  required: ['bookTitle', 'bookAuthor', 'status', 'sessions', ...(isNew ? ['month'] : [])],
  additionalProperties: false,
  properties: {
    ...(isNew ? { month: str } : {}),
    bookTitle: str,
    bookAuthor: str,
    status: { type: 'string', enum: ['draft', 'published'] },
    sessions: { type: 'array', maxItems: 20, items: sessionInput(!isNew) },
  },
});
const loginBody = {
  type: 'object',
  required: ['username', 'password'],
  additionalProperties: false,
  properties: { username: str, password: str },
};
const attendanceBody = {
  type: 'object',
  required: ['attended'],
  additionalProperties: false,
  properties: { attended: { type: 'boolean' } },
};
const walkinBody = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: { name: str, phone: str },
};

function sessionLabel(s) {
  const iso = toIso8(s.startsAt);
  return `第 ${s.index} 场（${iso.slice(0, 10)} ${iso.slice(11, 16)}）`;
}

function entryOfRegistration(r) {
  return { kind: 'registration', id: r.id, name: r.name, phone: r.phone, registeredAt: toIso8(r.registered_at), attended: r.attended };
}
function entryOfWalkin(w) {
  return { kind: 'walkin', id: w.id, name: w.name, phone: w.phone, recordedAt: toIso8(w.recorded_at) };
}

async function statsOf(db, sessionId) {
  const found = await loadSession(db, sessionId);
  return rosterStats(found.session);
}

export default async function adminRoutes(app) {
  const db = app.db;

  app.addHook('onRequest', async (req) => {
    if (req.routeOptions.url === '/api/admin/login') return;
    const token = req.cookies[COOKIE_NAME];
    const username = token ? await findSession(db, token) : null;
    const acct = username && app.config.accounts.get(username);
    // 账号已从机密中移除时，旧会话也不再有效。
    if (!acct) throw UNAUTH();
    req.organizer = { username: acct.username, displayName: acct.displayName };
  });

  app.post('/login', { schema: { body: loginBody } }, async (req, reply) => {
    const who = await checkLogin(app.config.accounts, req.body.username, req.body.password);
    if (!who) throw new ApiError(401, 'INVALID_CREDENTIALS', '用户名或密码不正确');
    const token = await createSession(db, who.username);
    reply.setCookie(COOKIE_NAME, token, cookieOptions);
    req.log.info('organizer logged in');
    return who;
  });

  app.post('/logout', async (req, reply) => {
    await deleteSession(db, req.cookies[COOKIE_NAME]);
    reply.clearCookie(COOKIE_NAME, { path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
    return reply.code(204).send();
  });

  app.get('/me', async (req) => req.organizer);

  app.get('/months', async (req) => {
    const now = clockNow(req);
    return { months: (await loadMonths(db)).map((m) => adminMonth(m, now)) };
  });

  app.get('/months/:month', async (req) => {
    const { month } = req.params;
    if (!isValidMonth(month)) throw MONTH_NOT_FOUND();
    const [m] = await loadMonths(db, { month });
    if (!m) throw MONTH_NOT_FOUND();
    return adminMonth(m, clockNow(req));
  });

  app.post('/months', { schema: { body: monthInput(true) } }, async (req, reply) => {
    const v = validateMonthInput(req.body, { isNew: true });
    if (v.fields) throw validationFailed(v.fields);
    const { month, bookTitle, bookAuthor, status, sessions } = v.value;
    await withTx(db, async (c) => {
      const ins = await c.query(
        `insert into months (month, book_title, book_author, status) values ($1, $2, $3, $4) on conflict (month) do nothing`,
        [month, bookTitle, bookAuthor, status],
      );
      if (!ins.rowCount) throw new ApiError(409, 'MONTH_EXISTS', '这个月份已经有书目，请到该月编辑');
      for (const s of sessions) {
        await c.query('insert into sessions (month, starts_at, ends_at, location, capacity) values ($1, $2, $3, $4, $5)', [
          month,
          fromBj(s.date, s.startTime),
          fromBj(s.date, s.endTime),
          s.location,
          s.capacity,
        ]);
      }
    });
    req.log.info({ month }, 'month created');
    const [m] = await loadMonths(db, { month });
    reply.code(201);
    return adminMonth(m, clockNow(req));
  });

  app.put('/months/:month', { schema: { body: monthInput(false) } }, async (req) => {
    const { month } = req.params;
    if (!isValidMonth(month)) throw MONTH_NOT_FOUND();
    await withTx(db, async (c) => {
      const exists = await c.query('select 1 from months where month = $1 for update', [month]);
      if (!exists.rowCount) throw MONTH_NOT_FOUND();
      const v = validateMonthInput(req.body, { isNew: false });
      if (v.fields) throw validationFailed(v.fields);
      const { bookTitle, bookAuthor, status, sessions } = v.value;

      // 先锁住该月全部场次（与报名、补记的行锁互斥），再读计数。
      await c.query('select id from sessions where month = $1 for update', [month]);
      const { rows: current } = await c.query(
        `select s.id, s.starts_at,
                (row_number() over (order by s.starts_at, s.id))::int as idx,
                (select count(*) from registrations r where r.session_id = s.id)::int as reg_count,
                (select count(*) from walkins k where k.session_id = s.id)::int as walkin_count
           from sessions s where s.month = $1 order by s.starts_at, s.id`,
        [month],
      );
      const byId = new Map(current.map((r) => [r.id, r]));
      const seen = new Set();
      for (const s of sessions) {
        if (s.id === undefined) continue;
        if (!byId.has(s.id) || seen.has(s.id)) throw new ApiError(400, 'UNKNOWN_SESSION', '要修改的场次不属于这个月份');
        seen.add(s.id);
      }
      const toDelete = current.filter((r) => !seen.has(r.id));
      for (const r of toDelete) {
        const label = sessionLabel({ index: r.idx, startsAt: r.starts_at });
        if (r.reg_count > 0) throw new ApiError(409, 'SESSION_HAS_REGISTRATIONS', `${label}已有报名，不能删除`);
        if (r.walkin_count > 0) throw new ApiError(409, 'SESSION_HAS_ATTENDANCE', `${label}已有到场记录，不能删除`);
      }
      try {
        for (const r of toDelete) await c.query('delete from sessions where id = $1', [r.id]);
      } catch (e) {
        if (e.code === '23503') {
          throw e.constraint === 'walkins_session_id_fkey'
            ? new ApiError(409, 'SESSION_HAS_ATTENDANCE', '要删除的场次已有到场记录，不能删除')
            : new ApiError(409, 'SESSION_HAS_REGISTRATIONS', '要删除的场次已有报名，不能删除');
        }
        throw e;
      }
      await c.query('update months set book_title = $2, book_author = $3, status = $4, updated_at = now() where month = $1', [
        month,
        bookTitle,
        bookAuthor,
        status,
      ]);
      for (const s of sessions) {
        const params = [fromBj(s.date, s.startTime), fromBj(s.date, s.endTime), s.location, s.capacity];
        if (s.id !== undefined) {
          await c.query('update sessions set starts_at = $2, ends_at = $3, location = $4, capacity = $5 where id = $1', [s.id, ...params]);
        } else {
          await c.query('insert into sessions (month, starts_at, ends_at, location, capacity) values ($1, $2, $3, $4, $5)', [month, ...params]);
        }
      }
    });
    req.log.info({ month }, 'month updated');
    const [m] = await loadMonths(db, { month });
    return adminMonth(m, clockNow(req));
  });

  app.get('/sessions/:id/roster', async (req) => {
    const id = parseId(req.params.id);
    const found = id && (await loadSession(db, id));
    if (!found) throw SESSION_NOT_FOUND();
    const { month: m, session: s } = found;
    const regs = await db.query(
      'select id, name, phone, registered_at, attended from registrations where session_id = $1 order by registered_at, id',
      [id],
    );
    const walks = await db.query('select id, name, phone, recorded_at from walkins where session_id = $1 order by recorded_at, id', [id]);
    return {
      session: { ...adminSession(s, clockNow(req)), bookTitle: m.bookTitle, bookAuthor: m.bookAuthor },
      stats: rosterStats(s),
      entries: [...regs.rows.map(entryOfRegistration), ...walks.rows.map(entryOfWalkin)],
    };
  });

  app.put('/registrations/:id/attendance', { schema: { body: attendanceBody } }, async (req) => {
    const id = parseId(req.params.id);
    const { rows } = id
      ? await db.query('update registrations set attended = $2 where id = $1 returning id, session_id, name, phone, registered_at, attended', [
          id,
          req.body.attended,
        ])
      : { rows: [] };
    if (!rows[0]) throw notFound('REGISTRATION_NOT_FOUND', '这条报名不存在，可能已被报名者取消');
    req.log.info({ sessionId: rows[0].session_id }, 'attendance updated');
    return { entry: entryOfRegistration(rows[0]), stats: await statsOf(db, rows[0].session_id) };
  });

  app.post('/sessions/:id/walkins', { schema: { body: walkinBody } }, async (req, reply) => {
    const v = validateWalkin(req.body);
    if (v.fields) throw validationFailed(v.fields);
    const id = parseId(req.params.id);
    if (!id) throw SESSION_NOT_FOUND();
    const row = await withTx(db, async (c) => {
      const s = await c.query('select id from sessions where id = $1 for update', [id]);
      if (!s.rowCount) throw SESSION_NOT_FOUND();
      const { rows } = await c.query(
        'insert into walkins (session_id, name, phone, recorded_at) values ($1, $2, $3, $4) returning id, name, phone, recorded_at',
        [id, v.value.name, v.value.phone, clockNow(req)],
      );
      return rows[0];
    });
    req.log.info({ sessionId: id }, 'walkin recorded');
    reply.code(201);
    return { entry: entryOfWalkin(row), stats: await statsOf(db, id) };
  });

  app.delete('/walkins/:id', async (req) => {
    const id = parseId(req.params.id);
    const { rows } = id ? await db.query('delete from walkins where id = $1 returning session_id', [id]) : { rows: [] };
    if (!rows[0]) throw notFound('WALKIN_NOT_FOUND', '这条补记不存在');
    req.log.info({ sessionId: rows[0].session_id }, 'walkin deleted');
    return { stats: await statsOf(db, rows[0].session_id) };
  });
}
