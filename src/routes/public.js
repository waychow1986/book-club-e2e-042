// 访客接口（编码计划 §4.2）。一律不返回报名人数、上限、姓名或手机号；草稿月份及其场次按不存在处理。
import { ApiError, notFound, validationFailed } from '../errors.js';
import { validateRegistration, validateCancel } from '../domain/validate.js';
import { maskPhone } from '../domain/phone.js';
import { currentMonth, isValidMonth } from '../domain/time.js';
import { now as clockNow } from '../clock.js';
import { withTx } from '../db.js';
import { loadMonths, loadSession } from '../queries.js';
import { publicMonth, publicSession, monthSummary, sessionInfo } from '../present.js';

const MONTH_NOT_FOUND = () => notFound('MONTH_NOT_FOUND', '这个月份不存在或尚未发布');
const SESSION_NOT_FOUND = () => notFound('SESSION_NOT_FOUND', '这一场不存在或尚未发布');

const str = { type: 'string' };
const registrationBody = {
  type: 'object',
  required: ['name', 'phone'],
  additionalProperties: false,
  properties: { name: str, phone: str },
};
const cancelBody = { type: 'object', required: ['phone'], additionalProperties: false, properties: { phone: str } };

/** 路径中的场次编号：只接受正整数，其余一律当作不存在。 */
export function parseId(raw) {
  if (typeof raw !== 'string' || !/^[1-9][0-9]{0,15}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** 已发布月份中所有未开始场次，按开始时间升序。 */
function upcoming(months, now) {
  const list = [];
  for (const m of months) for (const s of m.sessions) if (s.startsAt.getTime() > now.getTime()) list.push({ m, s });
  return list.sort((a, b) => a.s.startsAt - b.s.startsAt || a.s.id - b.s.id);
}

export default async function publicRoutes(app) {
  const db = app.db;

  app.get('/home', async (req) => {
    const now = clockNow(req);
    const months = await loadMonths(db, { publishedOnly: true });
    const cur = currentMonth(now);
    const up = upcoming(months, now);
    let next = null;
    if (up.length) {
      const { m, s } = up[0];
      const ps = publicSession(s, now);
      let alternative = null;
      if (ps.status === 'full') {
        const alt = up.slice(1).find((x) => publicSession(x.s, now).status === 'open');
        if (alt) alternative = { ...publicSession(alt.s, now), bookTitle: alt.m.bookTitle, bookAuthor: alt.m.bookAuthor };
      }
      next = { ...ps, bookTitle: m.bookTitle, bookAuthor: m.bookAuthor, alternative };
    }
    const current = months.find((m) => m.month === cur);
    return {
      currentMonth: cur,
      next,
      current: current ? publicMonth(current, now) : null,
      others: months.filter((m) => m.month !== cur).map((m) => monthSummary(m, now)),
    };
  });

  app.get('/months', async (req) => {
    const now = clockNow(req);
    const months = await loadMonths(db, { publishedOnly: true });
    return { months: months.map((m) => monthSummary(m, now)) };
  });

  app.get('/months/:month', async (req) => {
    const { month } = req.params;
    if (!isValidMonth(month)) throw MONTH_NOT_FOUND();
    const [m] = await loadMonths(db, { publishedOnly: true, month });
    if (!m) throw MONTH_NOT_FOUND();
    return publicMonth(m, clockNow(req));
  });

  app.get('/sessions/:id', async (req) => {
    const id = parseId(req.params.id);
    const found = id && (await loadSession(db, id, { publishedOnly: true }));
    if (!found) throw SESSION_NOT_FOUND();
    const now = clockNow(req);
    const { month: m, session: s } = found;
    return {
      ...publicSession(s, now),
      bookTitle: m.bookTitle,
      bookAuthor: m.bookAuthor,
      siblings: m.sessions.filter((x) => x.id !== s.id).map((x) => publicSession(x, now)),
    };
  });

  app.get('/cancellable-sessions', async (req) => {
    const now = clockNow(req);
    const months = await loadMonths(db, { publishedOnly: true });
    return { sessions: upcoming(months, now).map(({ m, s }) => ({ ...sessionInfo(s), bookTitle: m.bookTitle })) };
  });

  app.post('/sessions/:id/registrations', { schema: { body: registrationBody } }, async (req, reply) => {
    const v = validateRegistration(req.body);
    if (v.fields) throw validationFailed(v.fields);
    const id = parseId(req.params.id);
    if (!id) throw SESSION_NOT_FOUND();
    const now = clockNow(req);
    await withTx(db, async (c) => {
      const { rows } = await c.query(
        `select s.id, s.starts_at, s.capacity, m.status
           from sessions s join months m on m.month = s.month
          where s.id = $1 for update of s`,
        [id],
      );
      const s = rows[0];
      if (!s || s.status !== 'published') throw SESSION_NOT_FOUND();
      if (now.getTime() >= s.starts_at.getTime()) throw new ApiError(409, 'SESSION_STARTED', '报名已截止');
      const dup = await c.query('select 1 from registrations where session_id = $1 and phone = $2', [id, v.value.phone]);
      if (dup.rowCount) throw new ApiError(409, 'ALREADY_REGISTERED', '该手机号已经报名过这一场');
      const cnt = await c.query('select count(*)::int as n from registrations where session_id = $1', [id]);
      if (cnt.rows[0].n >= s.capacity) throw new ApiError(409, 'SESSION_FULL', '这一场已经报满，不设候补');
      try {
        await c.query('insert into registrations (session_id, name, phone, registered_at) values ($1, $2, $3, $4)', [
          id,
          v.value.name,
          v.value.phone,
          now,
        ]);
      } catch (e) {
        if (e.code === '23505' && e.constraint === 'registrations_session_phone_key') {
          throw new ApiError(409, 'ALREADY_REGISTERED', '该手机号已经报名过这一场');
        }
        throw e;
      }
    });
    req.log.info({ sessionId: id }, 'registration created');
    const { month: m, session: s } = await loadSession(db, id, { publishedOnly: true });
    reply.code(201);
    return {
      registration: {
        name: v.value.name,
        maskedPhone: maskPhone(v.value.phone),
        session: { ...publicSession(s, now), bookTitle: m.bookTitle, bookAuthor: m.bookAuthor },
      },
    };
  });

  // 取消报名：报过与没报过走同一段代码，响应只由场次与请求中的手机号决定（FR-018、FR-019）。
  app.post('/sessions/:id/cancellations', { schema: { body: cancelBody } }, async (req) => {
    const v = validateCancel(req.body);
    if (v.fields) throw validationFailed(v.fields);
    const id = parseId(req.params.id);
    if (!id) throw SESSION_NOT_FOUND();
    const now = clockNow(req);
    const info = await withTx(db, async (c) => {
      const { rows } = await c.query(
        `select s.id, s.month, s.starts_at, s.ends_at, s.location, m.status, m.book_title,
                (select count(*) from sessions x
                  where x.month = s.month and (x.starts_at < s.starts_at or (x.starts_at = s.starts_at and x.id <= s.id)))::int as idx
           from sessions s join months m on m.month = s.month
          where s.id = $1 for update of s`,
        [id],
      );
      const s = rows[0];
      if (!s || s.status !== 'published') throw SESSION_NOT_FOUND();
      if (now.getTime() >= s.starts_at.getTime()) throw new ApiError(409, 'SESSION_STARTED', '讨论已开始，不能再取消');
      await c.query('delete from registrations where session_id = $1 and phone = $2', [id, v.value.phone]);
      return {
        ...sessionInfo({ id: s.id, month: s.month, index: s.idx, startsAt: s.starts_at, endsAt: s.ends_at, location: s.location }),
        bookTitle: s.book_title,
      };
    });
    req.log.info({ sessionId: id }, 'cancellation processed');
    return { outcome: 'processed', maskedPhone: maskPhone(v.value.phone), session: info };
  });
}
